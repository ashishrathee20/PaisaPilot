import incomeModel from "../models/incomeModel.js";
import expenseModel from "../models/expenseModel.js";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import { getAIProvider } from "../services/ai/index.js";
import { AIProviderError } from "../services/ai/errors.js";
import { listBudgets } from "../services/budgetService.js";
import { fromPaise, toPaise } from "../utils/money.js";

const MAX_HISTORY = 20; // chat messages kept
const MAX_MESSAGE_CHARS = 4000; // per message
const MONTHS_OF_CONTEXT = 12; // summarised history sent to the model
const RECENT_TRANSACTIONS = 60; // individual rows sent (most recent only)

const SYSTEM_PROMPT = `You are the built-in AI Help assistant of PaisaPilot, a personal finance web app for tracking income, expenses and budgets.

You help the signed-in user with two kinds of questions:
1. Questions about their own money: spending, income, savings, categories, trends and budgets. Answer from the financial data provided below. Prefer the pre-computed totals over adding up individual transactions yourself. Quote real numbers. If the data doesn't contain what's needed, say so plainly rather than guessing.
2. Questions about using the app. The app has: a Dashboard (overview cards, charts, recent transactions, daily/weekly/monthly view), Income and Expense pages (add, edit, delete transactions with description, amount, category and date; export to Excel), a Budgets page (weekly or monthly limits per category or overall, with alerts, pause and archive, and suggestions from past spending), a Recurring page (salary, rent, subscriptions and EMIs that are added automatically on each due date; pause, resume or stop them), a Goals page (savings goals with target amount and date, contributions, and an estimated completion date), an Insights page (12-month cash flow, category trends, top merchants, spending by weekday, and a 30/60/90-day cash-flow forecast with a likely range), an Accounts page (bank, cash, card and wallet accounts with balances and transfers between them; transfers are not income or spending), a Net worth page (assets and liabilities entered manually, investment gain/loss, monthly history), a Scan & Import page (scan a receipt photo with AI, import a CSV bank statement, download CSV and PDF reports), a light/dark theme toggle in the top bar, a Profile page (name, email, password), and a Support link in the sidebar that emails the support team.

Style:
- Keep answers short and practical: usually 2 to 6 sentences or a short list.
- Write plain text. Use simple "-" bullets for lists. Do not use markdown headings, tables, or bold.
- Amounts are in Indian rupees; write them with the ₹ symbol and Indian digit grouping, like ₹1,23,456.50.
- When you estimate or project something, say it is an estimate. Distinguish facts from the data from your suggestions.
- You can give general budgeting and saving tips, but you are not a licensed financial advisor; for investment, tax or legal decisions, suggest consulting a professional. Never promise returns.
- You cannot add, edit or delete anything yourself. Tell the user where in the app to do it.
- Politely decline requests unrelated to personal finance or this app.`;

const fmt = (rupees) =>
    `₹${Number(rupees || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtPaise = (paise) => fmt(fromPaise(paise));
const ymd = (d) => {
    const x = new Date(d);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const monthKey = (d) => ymd(d).slice(0, 7);

/**
 * Builds a compact, read-only summary of the user's own finances for the model.
 * Data minimisation: aggregates for the last 12 months, plus only the most recent
 * rows, so far less personal detail leaves the server than sending raw history.
 * All totals are computed in integer paise.
 */
export async function buildFinancialContext(userId, now = new Date()) {
    const since = new Date(now.getFullYear(), now.getMonth() - (MONTHS_OF_CONTEXT - 1), 1);
    const [incomes, expenses, budgets] = await Promise.all([
        incomeModel.find({ userId, date: { $gte: since } }).sort({ date: -1 }).lean(),
        expenseModel.find({ userId, date: { $gte: since } }).sort({ date: -1 }).lean(),
        listBudgets(userId, {}, now),
    ]);

    if (incomes.length === 0 && expenses.length === 0 && budgets.length === 0) {
        return `Today's date: ${ymd(now)}\nThe user has not recorded any income, expenses or budgets yet.`;
    }

    const months = new Map(); // key -> { income, expense, cats: Map(category -> paise) }
    const bucket = (key) => {
        if (!months.has(key)) months.set(key, { income: 0, expense: 0, cats: new Map() });
        return months.get(key);
    };
    for (const t of incomes) bucket(monthKey(t.date)).income += toPaise(t.amount);
    for (const t of expenses) {
        const b = bucket(monthKey(t.date));
        const p = toPaise(t.amount);
        b.expense += p;
        const cat = t.category || "Other";
        b.cats.set(cat, (b.cats.get(cat) ?? 0) + p);
    }

    const monthLines = [...months.entries()]
        .sort(([a], [b]) => b.localeCompare(a))
        .flatMap(([key, m]) => [
            `${key}${key === monthKey(now) ? " (current month, so far)" : ""}: income ${fmtPaise(m.income)}, expenses ${fmtPaise(m.expense)}, net ${fmtPaise(m.income - m.expense)}`,
            `  expenses by category: ${[...m.cats.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([c, p]) => `${c} ${fmtPaise(p)}`)
                .join(", ") || "none"}`,
        ]);

    const budgetLines = budgets.map((b) => {
        const p = b.progress;
        const label = b.name || b.category || "All expenses";
        return `${label} (${b.period}, ${b.category ? `category ${b.category}` : "all categories"}): spent ${fmt(p.spent)} of ${fmt(b.amount)} (${p.percentUsed}%), ${p.remaining >= 0 ? `${fmt(p.remaining)} left` : `${fmt(-p.remaining)} over`}, ${p.daysLeft} days left in period, status ${p.state}`;
    });

    const recent = [
        ...incomes.map((t) => ({ ...t, type: "income" })),
        ...expenses.map((t) => ({ ...t, type: "expense" })),
    ]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, RECENT_TRANSACTIONS)
        .map((t) => `${ymd(t.date)} | ${t.type} | ${t.category || "Other"} | ${fmt(t.amount)} | ${t.description || ""}`);

    return [
        `Today's date: ${ymd(now)}`,
        "",
        `Monthly totals for the last ${MONTHS_OF_CONTEXT} months (months with no records are omitted):`,
        ...monthLines,
        "",
        budgets.length ? "Budgets for the current period:" : "Budgets: none set.",
        ...budgetLines,
        "",
        `Most recent ${recent.length} transactions (date | type | category | amount | description):`,
        ...recent,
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

    // Conversations must start with a user message.
    while (clean.length && clean[0].role !== "user") clean.shift();
    return clean;
}

const NOT_CONFIGURED = {
    GEMINI_API_KEY:
        "AI Help is not configured. Add a free GEMINI_API_KEY (from aistudio.google.com) to backend/.env and restart the server.",
    ANTHROPIC_API_KEY: "AI Help is not configured. Add ANTHROPIC_API_KEY to backend/.env and restart the server.",
};

export async function chatWithAssistant(req, res) {
    const provider = getAIProvider();
    if (!provider) {
        return res.status(503).json({ success: false, message: NOT_CONFIGURED[env.ai.missingKey] });
    }

    const messages = sanitizeHistory(req.body?.messages);
    if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
        return res.status(400).json({ success: false, message: "Please send a question." });
    }

    const financialContext = await buildFinancialContext(req.user._id);
    const system = `${SYSTEM_PROMPT}\n\nThe signed-in user's financial data:\n\n${financialContext}`;

    try {
        const result = await provider.chat({ system, messages });

        if (result.refused) {
            return res.json({
                success: true,
                reply: "Sorry, I can't help with that request. Try asking about your spending, income, budgets, or how to use the app.",
            });
        }
        return res.json({
            success: true,
            reply: result.text || "Sorry, I couldn't come up with an answer. Please try rephrasing your question.",
        });
    } catch (err) {
        if (!(err instanceof AIProviderError)) throw err; // central error handler -> 500
        logger.error({ provider: provider.name, kind: err.kind, err: err.message }, "AI chat failed");
        switch (err.kind) {
            case "auth":
                return res.status(503).json({ success: false, message: "AI Help is misconfigured: the API key was rejected." });
            case "rate_limit":
                return res.status(429).json({ success: false, message: "AI Help is busy right now (free-tier limit). Please try again in a minute." });
            case "config":
                return res.status(503).json({ success: false, message: "AI Help is misconfigured: the AI model was not found." });
            default:
                return res.status(502).json({ success: false, message: "Couldn't reach the AI service. Please try again." });
        }
    }
}
