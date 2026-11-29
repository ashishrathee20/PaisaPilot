import crypto from "node:crypto";
import { parse } from "csv-parse/sync";
import Income from "../models/incomeModel.js";
import Expense from "../models/expenseModel.js";
import { badRequest } from "../lib/errors.js";
import { categorize, normalizeDescription } from "../utils/categorize.js";
import { fromPaise, toPaise } from "../utils/money.js";

export const MAX_ROWS = 5000;
const SAMPLE_ROWS = 20;
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };

// ------------------------------------------------------------------ parsing

export function parseCsv(buffer) {
    const text = buffer.toString("utf8");
    if (text.slice(0, 2048).includes("\u0000")) throw badRequest("That doesn't look like a CSV text file.");
    let records;
    try {
        records = parse(text, { bom: true, skip_empty_lines: true, trim: true, relax_column_count: true });
    } catch (err) {
        throw badRequest(`Could not read the CSV: ${err.message}`);
    }
    // Bank exports often have a few title lines before the real header row: use the first
    // row that has at least 3 non-empty cells and a date-ish or amount-ish column name.
    const headerIdx = records.findIndex(
        (r) => r.filter(Boolean).length >= 3 && r.some((c) => /date|amount|debit|credit|withdraw|deposit|narration|description|particular/i.test(c)),
    );
    if (headerIdx === -1) throw badRequest("Couldn't find a header row with columns like Date, Description and Amount.");
    const headers = records[headerIdx].map((h, i) => h || `Column ${i + 1}`);
    const rows = records.slice(headerIdx + 1).filter((r) => r.some(Boolean));
    if (rows.length === 0) throw badRequest("The CSV has a header but no rows.");
    if (rows.length > MAX_ROWS) throw badRequest(`Too many rows (${rows.length}). Import at most ${MAX_ROWS} at a time.`);
    return { headers, rows, headerRow: headerIdx + 1 };
}

/** Best-guess column mapping from header names; the user can change it in the preview. */
export function suggestMapping(headers) {
    const find = (re) => headers.find((h) => re.test(h)) ?? null;
    const debit = find(/debit|withdraw|dr\.?\s*amount|paid out/i);
    const credit = find(/credit|deposit|cr\.?\s*amount|paid in/i);
    return {
        date: find(/(txn|transaction|value|posting)?\s*date/i),
        description: find(/narration|description|particular|remark|details|merchant|payee/i),
        amount: debit && credit ? null : find(/amount|amt/i),
        debit: debit && credit ? debit : null,
        credit: debit && credit ? credit : null,
        type: find(/^(type|dr\s*\/\s*cr|cr\s*\/\s*dr|txn type)$/i),
        category: find(/^category$/i),
        dateFormat: "DMY",
        amountSign: "negativeIsExpense",
    };
}

/** "₹1,23,456.50", "1234.50 Dr", "(500)", "-250" -> { paise, sign } (sign -1 = money out) */
export function parseAmount(raw) {
    let s = String(raw ?? "").trim();
    if (!s) return null;
    let sign = 1;
    if (/\bdr\.?$/i.test(s)) { sign = -1; s = s.replace(/\bdr\.?$/i, ""); }
    else if (/\bcr\.?$/i.test(s)) { s = s.replace(/\bcr\.?$/i, ""); }
    if (/^\(.*\)$/.test(s)) { sign = -1; s = s.slice(1, -1); }
    s = s.replace(/[₹$,\s]|rs\.?|inr/gi, "");
    if (s.startsWith("-")) { sign *= -1; s = s.slice(1); }
    if (s.startsWith("+")) s = s.slice(1);
    if (!/^\d+(\.\d+)?$/.test(s)) return undefined; // present but not a number
    const paise = toPaise(Number(s));
    return { paise, sign };
}

/** Parses dates like 05/11/2026, 05-11-26, 2026-11-05, 05 Nov 2026, Nov 5, 2026. Returns local noon. */
export function parseDate(raw, format = "DMY") {
    const s = String(raw ?? "").trim();
    if (!s) return null;
    let y;
    let m;
    let d;
    let match;
    if ((match = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) {
        [, y, m, d] = match.map(Number);
        m -= 1;
    } else if ((match = s.match(/^(\d{1,2})[-/. ]([A-Za-z]{3,4})[a-z]*[-/. ,]+(\d{2,4})/))) {
        d = Number(match[1]);
        m = MONTHS[match[2].toLowerCase()];
        y = Number(match[3]);
    } else if ((match = s.match(/^([A-Za-z]{3,4})[a-z]*[ -](\d{1,2}),?[ -](\d{2,4})/))) {
        m = MONTHS[match[1].toLowerCase()];
        d = Number(match[2]);
        y = Number(match[3]);
    } else if ((match = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) {
        const [a, b, c] = [Number(match[1]), Number(match[2]), Number(match[3])];
        if (format === "MDY") { m = a - 1; d = b; } else { d = a; m = b - 1; }
        y = c;
    } else {
        return undefined;
    }
    if (m === undefined || Number.isNaN(m)) return undefined;
    if (y < 100) y += 2000;
    const date = new Date(y, m, d, 12);
    // Reject impossible dates like 31/02 (JS would roll them over).
    if (date.getFullYear() !== y || date.getMonth() !== m || date.getDate() !== d) return undefined;
    if (y < 1990 || date > new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)) return undefined;
    return date;
}

const INCOME_WORDS = /^(cr|credit|income|deposit|in|received)$/i;
const EXPENSE_WORDS = /^(dr|debit|expense|withdrawal|out|paid|payment)$/i;
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Validates and normalises every row. Returns transactions ready to insert plus a list of
 * rejected rows with reasons. Nothing is written here.
 */
export function buildTransactions({ headers, rows, headerRow }, mapping) {
    const col = (name) => (mapping[name] ? headers.indexOf(mapping[name]) : -1);
    const idx = Object.fromEntries(["date", "description", "amount", "debit", "credit", "type", "category"].map((k) => [k, col(k)]));
    if (idx.date < 0) throw badRequest("Choose which column holds the date.");
    if (idx.amount < 0 && idx.debit < 0 && idx.credit < 0) throw badRequest("Choose an amount column, or debit and credit columns.");

    const valid = [];
    const rejected = [];
    const seen = new Map(); // identical rows within one file get distinct ordinals

    rows.forEach((r, i) => {
        const rowNumber = headerRow + i + 1; // 1-based line number in the file
        const reject = (reason) => rejected.push({ row: rowNumber, reason, values: r.slice(0, 6) });

        const date = parseDate(r[idx.date], mapping.dateFormat);
        if (date === null) return reject("Missing date");
        if (date === undefined) return reject(`Unrecognised date "${r[idx.date]}"`);

        let type;
        let paise;
        if (idx.debit >= 0 || idx.credit >= 0) {
            const debit = idx.debit >= 0 ? parseAmount(r[idx.debit]) : null;
            const credit = idx.credit >= 0 ? parseAmount(r[idx.credit]) : null;
            if (debit === undefined || credit === undefined) return reject("Debit/credit is not a number");
            if (debit?.paise > 0 && credit?.paise > 0) return reject("Row has both a debit and a credit");
            if (debit?.paise > 0) { type = "expense"; paise = debit.paise; }
            else if (credit?.paise > 0) { type = "income"; paise = credit.paise; }
            else return reject("No debit or credit amount");
        } else {
            const amt = parseAmount(r[idx.amount]);
            if (amt === null) return reject("Missing amount");
            if (amt === undefined) return reject(`Amount "${r[idx.amount]}" is not a number`);
            if (amt.paise === 0) return reject("Amount is zero");
            paise = amt.paise;
            const typeCell = idx.type >= 0 ? String(r[idx.type] ?? "").trim() : "";
            if (INCOME_WORDS.test(typeCell)) type = "income";
            else if (EXPENSE_WORDS.test(typeCell)) type = "expense";
            else if (mapping.amountSign === "allExpense") type = "expense";
            else if (mapping.amountSign === "allIncome") type = "income";
            else type = amt.sign < 0 ? "expense" : "income";
        }
        if (paise > toPaise(1e10)) return reject("Amount is too large");

        const rawDesc = idx.description >= 0 ? r[idx.description] : "";
        const description = normalizeDescription(rawDesc);
        const providedCategory = idx.category >= 0 ? String(r[idx.category] ?? "").trim().slice(0, 50) : "";
        const category = providedCategory || categorize(`${rawDesc} ${description}`, type);

        const key = `${type}|${ymd(date)}|${paise}|${description.toLowerCase()}`;
        const ordinal = (seen.get(key) ?? 0) + 1;
        seen.set(key, ordinal);

        valid.push({
            type,
            date,
            description,
            category,
            amount: fromPaise(paise),
            importFingerprint: crypto.createHash("sha256").update(`${key}#${ordinal}`).digest("hex"),
        });
    });
    return { valid, rejected };
}

// ------------------------------------------------------------------ API

export function preview(buffer, chosenMapping) {
    const parsed = parseCsv(buffer);
    const suggested = suggestMapping(parsed.headers);
    const mapping = chosenMapping ?? suggested;
    let sample = [];
    try {
        sample = buildTransactions({ ...parsed, rows: parsed.rows.slice(0, SAMPLE_ROWS) }, mapping);
    } catch {
        sample = { valid: [], rejected: [] }; // mapping incomplete; the user will pick columns
    }
    return {
        headers: parsed.headers,
        rows: parsed.rows.slice(0, SAMPLE_ROWS),
        totalRows: parsed.rows.length,
        suggestedMapping: suggested,
        mappingUsed: mapping,
        sampleParsed: sample.valid,
        sampleRejected: sample.rejected,
    };
}

async function insertDeduped(Model, docs) {
    if (!docs.length) return { inserted: 0, duplicates: 0 };
    try {
        const res = await Model.insertMany(docs, { ordered: false });
        return { inserted: res.length, duplicates: 0 };
    } catch (err) {
        const writeErrors = err.writeErrors ?? [];
        if (!writeErrors.length || writeErrors.some((e) => (e.code ?? e.err?.code) !== 11000)) throw err;
        return { inserted: docs.length - writeErrors.length, duplicates: writeErrors.length };
    }
}

/**
 * Imports every valid row. Re-importing the same file (or overlapping statements) is safe:
 * each row's fingerprint is unique per user, so already-imported rows are skipped.
 */
export async function commit(userId, buffer, mapping) {
    const parsed = parseCsv(buffer);
    const { valid, rejected } = buildTransactions(parsed, mapping);
    const withUser = (t) => ({ ...t, userId });
    const [inc, exp] = await Promise.all([
        insertDeduped(Income, valid.filter((t) => t.type === "income").map(withUser)),
        insertDeduped(Expense, valid.filter((t) => t.type === "expense").map(withUser)),
    ]);
    return {
        totalRows: parsed.rows.length,
        imported: inc.inserted + exp.inserted,
        importedIncome: inc.inserted,
        importedExpenses: exp.inserted,
        duplicatesSkipped: inc.duplicates + exp.duplicates,
        rejectedCount: rejected.length,
        rejected: rejected.slice(0, 200),
    };
}
