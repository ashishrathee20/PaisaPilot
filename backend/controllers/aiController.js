import Anthropic from "@anthropic-ai/sdk";
import incomeModel from "../models/incomeModel.js";
import expenseModel from "../models/expenseModel.js";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";

// The client reads ANTHROPIC_API_KEY from the environment (backend/.env).
// Created lazily so the server still starts if the key isn't set yet.
let client = null;
const getClient = () => {
    if (!client) client = new Anthropic();
    return client;
};

const MODEL = "claude-opus-5-5";
const MAX_HISTORY = 20;          // messages kept from the chat history
const MAX_MESSAGE_CHARS = 4000;  // per message
const MAX_TRANSACTIONS = 300;    // most recent transactions sent as context

const SYSTEM_PROMPT = `You are the built-in AI Help assistant of an expense tracker and personal finance web app.

You help the signed-in user with two kinds of questions:
1. Questions about their own money: spending, income, savings, categories, trends, budgets. Answer these from the financial data provided below. Do the arithmetic carefully and quote real numbers from the data. If the data doesn't contain what's needed, say so plainly rather than guessing.
2. Questions about using the app. The app has: a Dashboard (overview cards, charts, recent transactions, time frame filter), an Income page and an Expense page (add, edit, delete transactions, each with description, amount, category and date; export to Excel), a Profile page (update name/email, change password), and a Support link in the sidebar that emails the support team.

Style:
- Keep answers short and practical: usually 2 to 6 sentences or a short list.
- Write plain text. Use simple "-" bullets for lists. Do not use markdown headings, tables, or bold.
- Amounts are in Indian rupees (INR); format them with the ₹ symbol and Indian digit grouping, like ₹1,23,456.50.
- You can give general budgeting and saving tips, but you are not a licensed financial advisor; for investment, tax or legal decisions, suggest consulting a professional.
- You cannot add, edit or delete transactions yourself. Tell the user where in the app to do it.
- Politely decline requests unrelated to personal finance or this app.`;

const fmt = (n) =>
    `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (d) => new Date(d).toISOString().slice(0, 10);

// Build a compact text summary of the user's transactions for the model.
async function buildFinancialContext(userId) {
    const [incomes, expenses] = await Promise.all([
        incomeModel.find({ userId }).sort({ date: -1 }).limit(MAX_TRANSACTIONS).lean(),
        expenseModel.find({ userId }).sort({ date: -1 }).limit(MAX_TRANSACTIONS).lean(),
    ]);

    if (incomes.length === 0 && expenses.length === 0) {
        return "The user has not recorded any income or expenses yet.";
    }

    const all = [
        ...incomes.map((t) => ({ ...t, type: "income" })),
        ...expenses.map((t) => ({ ...t, type: "expense" })),
    ]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, MAX_TRANSACTIONS);

    // Monthly totals and expense categories
    const months = {};
    const categories = {};
    let totalIncome = 0;
    let totalExpense = 0;
    for (const t of all) {
        const month = day(t.date).slice(0, 7);
        months[month] ??= { income: 0, expense: 0 };
        const amount = Number(t.amount || 0);
        months[month][t.type] += amount;
        if (t.type === "income") totalIncome += amount;
        else {
            totalExpense += amount;
            const cat = t.category || "Other";
            categories[cat] = (categories[cat] || 0) + amount;
        }
    }

    const monthLines = Object.entries(months)
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([m, v]) => `${m}: income ${fmt(v.income)}, expenses ${fmt(v.expense)}, net ${fmt(v.income - v.expense)}`);

    const categoryLines = Object.entries(categories)
        .sort((a, b) => b[1] - a[1])
        .map(([c, v]) => `${c}: ${fmt(v)}`);

    const txLines = all.map(
        (t) => `${day(t.date)} | ${t.type} | ${t.category || "Other"} | ${fmt(t.amount)} | ${t.description || ""}`,
    );

    return [
        `Today's date: ${day(new Date())}`,
        `Transactions included: ${all.length} (most recent first${all.length >= MAX_TRANSACTIONS ? "; older ones omitted" : ""})`,
        `Totals over these transactions: income ${fmt(totalIncome)}, expenses ${fmt(totalExpense)}, net ${fmt(totalIncome - totalExpense)}`,
        "",
        "Monthly totals:",
        ...monthLines,
        "",
        "Expenses by category:",
        ...categoryLines,
        "",
        "Transactions (date | type | category | amount | description):",
        ...txLines,
    ].join("\n");
}

// Keep only well-formed user/assistant text messages, trimmed to limits.
function sanitizeHistory(messages) {
    if (!Array.isArray(messages)) return [];
    const clean = messages
        .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
        .map((m) => ({ role: m.role, content: m.content.trim().slice(0, MAX_MESSAGE_CHARS) }))
        .filter((m) => m.content.length > 0)
        .slice(-MAX_HISTORY);

    // The API requires the conversation to start with a user message.
    while (clean.length && clean[0].role !== "user") clean.shift();
    return clean;
}

export async function chatWithAssistant(req, res) {
    if (!env.aiEnabled) {
        return res.status(503).json({
            success: false,
            message: "AI Help is not configured. Add ANTHROPIC_API_KEY to backend/.env and restart the server.",
        });
    }

    const messages = sanitizeHistory(req.body?.messages);
    if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
        return res.status(400).json({ success: false, message: "Please send a question." });
    }

    try {
        const financialContext = await buildFinancialContext(req.user._id);

        const response = await getClient().beta.messages.create({
            model: MODEL,
            max_tokens: 16000,
            output_config: { effort: "low" },
            // If Claude Opus 5.5 declines on safety grounds, the API retries on a fallback model.
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            system: [
                { type: "text", text: SYSTEM_PROMPT },
                { type: "text", text: `The signed-in user's financial data:\n\n${financialContext}` },
            ],
            messages,
        });

        if (response.stop_reason === "refusal") {
            return res.status(200).json({
                success: true,
                reply: "Sorry, I can't help with that request. Try asking about your spending, income, or how to use the app.",
            });
        }

        const reply = response.content
            .filter((block) => block.type === "text")
            .map((block) => block.text)
            .join("")
            .trim();

        return res.status(200).json({
            success: true,
            reply: reply || "Sorry, I couldn't come up with an answer. Please try rephrasing your question.",
        });
    } catch (err) {
        if (err instanceof Anthropic.AuthenticationError) {
            logger.error("AI chat: invalid ANTHROPIC_API_KEY");
            return res.status(503).json({ success: false, message: "AI Help is misconfigured (invalid API key)." });
        }
        if (err instanceof Anthropic.RateLimitError) {
            return res.status(429).json({ success: false, message: "AI Help is busy right now. Please try again in a moment." });
        }
        if (err instanceof Anthropic.APIConnectionError) {
            logger.error({ err: err.message }, "AI chat: could not reach the Anthropic API");
            return res.status(502).json({ success: false, message: "Couldn't reach the AI service. Please try again." });
        }
        if (err instanceof Anthropic.APIError) {
            logger.error({ status: err.status, err: err.message }, "AI chat: API error");
            return res.status(502).json({ success: false, message: "The AI service returned an error. Please try again." });
        }
        logger.error({ err }, "AI chat error");
        return res.status(500).json({ success: false, message: "Something went wrong with AI Help." });
    }
}
