import PDFDocument from "pdfkit";
import Income from "../models/incomeModel.js";
import Expense from "../models/expenseModel.js";
import { fromPaise, percentOf, toPaise } from "../utils/money.js";

const ymd = (d) => {
    const x = new Date(d);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

/** Default period: the current calendar month. `to` is inclusive (whole day). */
export function resolveRange({ from, to } = {}, now = new Date()) {
    const start = from ? new Date(from) : new Date(now.getFullYear(), now.getMonth(), 1);
    const endBase = to ? new Date(to) : now;
    const end = new Date(endBase.getFullYear(), endBase.getMonth(), endBase.getDate(), 23, 59, 59, 999);
    return { start: new Date(start.getFullYear(), start.getMonth(), start.getDate()), end };
}

async function fetchTransactions(userId, { start, end }) {
    const filter = { userId, date: { $gte: start, $lte: end } };
    const [incomes, expenses] = await Promise.all([Income.find(filter).lean(), Expense.find(filter).lean()]);
    return [
        ...incomes.map((t) => ({ ...t, type: "income" })),
        ...expenses.map((t) => ({ ...t, type: "expense" })),
    ].sort((a, b) => new Date(a.date) - new Date(b.date));
}

// Spreadsheet apps execute cells starting with = + - @ as formulas ("CSV injection").
const safeCell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function transactionsCsv(userId, range) {
    const rows = await fetchTransactions(userId, range);
    const lines = [["Date", "Type", "Description", "Category", "Amount (INR)"].join(",")];
    for (const t of rows) {
        lines.push([ymd(t.date), t.type, t.description, t.category, fromPaise(toPaise(t.amount)).toFixed(2)].map(safeCell).join(","));
    }
    return `﻿${lines.join("\r\n")}\r\n`; // BOM so Excel opens UTF-8 correctly
}

/** Aggregated figures for the report period, all in integer paise. */
export function summarize(rows) {
    let income = 0;
    let expense = 0;
    const byCategory = new Map();
    const byMonth = new Map();
    for (const t of rows) {
        const p = toPaise(t.amount);
        const month = ymd(t.date).slice(0, 7);
        if (!byMonth.has(month)) byMonth.set(month, { income: 0, expense: 0 });
        byMonth.get(month)[t.type] += p;
        if (t.type === "income") income += p;
        else {
            expense += p;
            byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + p);
        }
    }
    const net = income - expense;
    return {
        income: fromPaise(income),
        expense: fromPaise(expense),
        net: fromPaise(net),
        savingsRate: percentOf(fromPaise(net), fromPaise(income)),
        categories: [...byCategory.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([category, p]) => ({ category, amount: fromPaise(p), percent: expense ? Math.round((p / expense) * 100) : 0 })),
        months: [...byMonth.entries()].sort().map(([month, v]) => ({ month, income: fromPaise(v.income), expense: fromPaise(v.expense), net: fromPaise(v.income - v.expense) })),
        largest: rows.filter((t) => t.type === "expense").sort((a, b) => b.amount - a.amount).slice(0, 10),
        count: rows.length,
    };
}

// The PDF standard fonts have no ₹ glyph, so amounts are written as "Rs." with Indian grouping.
const rs = (n) => `Rs. ${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Streams a one-or-two page PDF summary into `out` (an HTTP response). */
export async function summaryPdf(userId, userName, range, out) {
    const rows = await fetchTransactions(userId, range);
    const s = summarize(rows);
    const doc = new PDFDocument({ size: "A4", margin: 50, info: { Title: "PaisaPilot financial summary", Author: "PaisaPilot" } });
    doc.pipe(out);

    const indigo = "#4338ca";
    const gray = "#4b5563";
    doc.fillColor(indigo).font("Helvetica-Bold").fontSize(20).text("PaisaPilot");
    doc.fillColor("#111827").fontSize(14).text("Financial summary");
    doc.fillColor(gray).font("Helvetica").fontSize(10)
        .text(`${userName} · ${ymd(range.start)} to ${ymd(range.end)} · ${s.count} transactions · generated ${ymd(new Date())}`);
    doc.moveDown(1.2);

    const kpis = [["Income", rs(s.income)], ["Expenses", rs(s.expense)], ["Net savings", rs(s.net)], ["Savings rate", `${s.savingsRate}%`]];
    const startY = doc.y;
    kpis.forEach(([label, value], i) => {
        const x = 50 + i * 125;
        doc.roundedRect(x, startY, 118, 52, 6).strokeColor("#e5e7eb").stroke();
        doc.fillColor(gray).font("Helvetica").fontSize(9).text(label, x + 10, startY + 10, { width: 100 });
        doc.fillColor("#111827").font("Helvetica-Bold").fontSize(11).text(value, x + 10, startY + 26, { width: 104 });
    });
    doc.x = 50;
    doc.y = startY + 70;

    const table = (title, headers, data, widths) => {
        if (doc.y > 700) doc.addPage();
        doc.fillColor(indigo).font("Helvetica-Bold").fontSize(12).text(title, 50);
        doc.moveDown(0.4);
        const drawRow = (cells, bold) => {
            if (doc.y > 760) doc.addPage();
            const y = doc.y;
            let x = 50;
            cells.forEach((c, i) => {
                doc.fillColor(bold ? gray : "#111827").font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(9.5)
                    .text(String(c), x, y, { width: widths[i] - 8, align: i === 0 ? "left" : "right", lineBreak: false, ellipsis: true });
                x += widths[i];
            });
            doc.y = y + 16;
            doc.moveTo(50, doc.y - 3).lineTo(545, doc.y - 3).strokeColor("#f3f4f6").stroke();
        };
        drawRow(headers, true);
        if (!data.length) drawRow(["No data in this period", ...headers.slice(1).map(() => "")]);
        data.forEach((r) => drawRow(r));
        doc.moveDown(1);
    };

    table("Spending by category", ["Category", "Amount", "Share"], s.categories.map((c) => [c.category, rs(c.amount), `${c.percent}%`]), [245, 170, 80]);
    table("Month by month", ["Month", "Income", "Expenses", "Net"], s.months.map((m) => [m.month, rs(m.income), rs(m.expense), rs(m.net)]), [125, 125, 125, 120]);
    table("Largest expenses", ["Date · Description", "Category", "Amount"], s.largest.map((t) => [`${ymd(t.date)} · ${t.description}`, t.category, rs(t.amount)]), [275, 110, 110]);

    doc.fillColor("#9ca3af").font("Helvetica").fontSize(8)
        .text("Figures are calculated from the transactions recorded in PaisaPilot. Amounts in Indian rupees.", 50, doc.y + 10);
    doc.end();
}
