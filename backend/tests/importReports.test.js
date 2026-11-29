import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import Income from "../models/incomeModel.js";
import Expense from "../models/expenseModel.js";
import { app, registerUser } from "./helpers.js";

beforeAll(async () => {
    await Promise.all([Income.init(), Expense.init()]);
});

const d = (daysAgo) => {
    const x = new Date();
    x.setDate(x.getDate() - daysAgo);
    return `${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}/${x.getFullYear()}`;
};

// A typical bank statement: title lines, then a header, separate withdrawal/deposit columns.
const statement = () =>
    Buffer.from(
        [
            "HDFC BANK LTD",
            "Statement of account",
            "Txn Date,Narration,Ref No,Withdrawal Amt,Deposit Amt,Balance",
            `${d(5)},UPI/412345678901/SWIGGY/swiggy@icici/Payment,1,450.00,,10000`,
            `${d(5)},UPI/412345678901/SWIGGY/swiggy@icici/Payment,2,450.00,,9550`, // genuine second order, same day
            `${d(4)},NEFT-HDFC0001234-ACME CORP-SALARY,3,,"65,000.00",74550`,
            `${d(3)},UBER INDIA,4,312.50,,74237.5`,
            `31/02/2026,BAD DATE ROW,5,100,,0`,
            `${d(2)},NO AMOUNT,6,,,0`,
            `${d(1)},Coffee,7,abc,,0`,
        ].join("\n"),
    );

const mapping = {
    date: "Txn Date",
    description: "Narration",
    debit: "Withdrawal Amt",
    credit: "Deposit Amt",
    dateFormat: "DMY",
};

describe("CSV import", () => {
    it("previews with a suggested mapping and sample rows", async () => {
        const user = await registerUser();
        const res = await user.upload("/api/import/preview", statement());
        expect(res.status).toBe(200);
        const p = res.body.data;
        expect(p.totalRows).toBe(7);
        expect(p.suggestedMapping).toMatchObject({ date: "Txn Date", description: "Narration", debit: "Withdrawal Amt", credit: "Deposit Amt" });
        expect(p.sampleParsed[0]).toMatchObject({ type: "expense", description: "SWIGGY", category: "Food", amount: 450 });
        expect(p.sampleRejected.map((r) => r.reason)).toEqual(
            expect.arrayContaining([expect.stringMatching(/date/i), "No debit or credit amount", "Debit/credit is not a number"]),
        );
    });

    it("imports valid rows, reports rejected ones, and skips everything on re-import", async () => {
        const user = await registerUser();
        const first = await user.upload("/api/import/commit", statement(), "statement.csv", { mapping });
        expect(first.status).toBe(201);
        expect(first.body.data).toMatchObject({ totalRows: 7, imported: 4, importedIncome: 1, importedExpenses: 3, duplicatesSkipped: 0, rejectedCount: 3 });

        const expenses = (await user.get("/api/expense/get")).body;
        expect(expenses.filter((e) => e.description === "SWIGGY")).toHaveLength(2); // both real orders kept
        expect(expenses.find((e) => e.description === "UBER INDIA")).toMatchObject({ amount: 312.5, category: "Transport" });
        const income = (await user.get("/api/income/get")).body;
        expect(income[0]).toMatchObject({ amount: 65000, category: "Salary" });

        const again = await user.upload("/api/import/commit", statement(), "statement.csv", { mapping });
        expect(again.body.data).toMatchObject({ imported: 0, duplicatesSkipped: 4 });
        expect((await user.get("/api/expense/get")).body).toHaveLength(3);
    });

    it("supports a single signed amount column and a type column", async () => {
        const user = await registerUser();
        const csv = Buffer.from(["Date,Description,Amount,Type", `${d(2)},Netflix,649,DR`, `${d(1)},Refund,-200,`, `${d(1)},Interest,55.10,CR`].join("\n"));
        const res = await user.upload("/api/import/commit", csv, "a.csv", { mapping: { date: "Date", description: "Description", amount: "Amount", type: "Type" } });
        expect(res.body.data).toMatchObject({ imported: 3, importedIncome: 1, importedExpenses: 2 });
    });

    it("keeps imports per user: the same file imports for a second user", async () => {
        const alice = await registerUser();
        const bob = await registerUser();
        await alice.upload("/api/import/commit", statement(), "s.csv", { mapping });
        const res = await bob.upload("/api/import/commit", statement(), "s.csv", { mapping });
        expect(res.body.data.imported).toBe(4);
        expect((await alice.get("/api/expense/get")).body).toHaveLength(3);
    });

    it("rejects non-CSV uploads, binary content, oversize files and bad mappings", async () => {
        const user = await registerUser();
        expect((await user.upload("/api/import/preview", Buffer.from("x"), "photo.png")).status).toBe(400);
        expect((await user.upload("/api/import/preview", Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0, 0]), "fake.csv")).status).toBe(400);
        expect((await user.upload("/api/import/preview", Buffer.alloc(2 * 1024 * 1024 + 10, 65), "big.csv")).status).toBe(400);
        expect((await user.upload("/api/import/preview", Buffer.from("just,some\nrandom,text"), "x.csv")).status).toBe(400);
        expect((await user.upload("/api/import/commit", statement(), "s.csv", { mapping: { description: "Narration" } })).status).toBe(400);
        expect((await user.upload("/api/import/commit", statement(), "s.csv", { mapping: "{not json" })).status).toBe(400);
        expect((await request(app).post("/api/import/preview").attach("file", statement(), "s.csv")).status).toBe(401);
    });
});

describe("reports", () => {
    it("exports the period's transactions as CSV, neutralising formula cells", async () => {
        const user = await registerUser();
        const today = new Date().toISOString();
        await user.post("/api/expense/add", { description: '=HYPERLINK("http://evil")', amount: 100, category: "Other", date: today });
        await user.post("/api/income/add", { description: "Salary, November", amount: 65000, category: "Salary", date: today });
        const res = await user.get("/api/reports/transactions.csv");
        expect(res.status).toBe(200);
        expect(res.headers["content-type"]).toMatch(/text\/csv/);
        const lines = res.text.replace(/^﻿/, "").trim().split(/\r\n/);
        expect(lines[0]).toBe("Date,Type,Description,Category,Amount (INR)");
        expect(lines).toHaveLength(3);
        expect(res.text).toContain(`"'=HYPERLINK(""http://evil"")"`);
        expect(res.text).toContain('"Salary, November"');
    });

    it("produces a PDF summary and validates the date range", async () => {
        const user = await registerUser();
        await user.post("/api/expense/add", { description: "Rent", amount: 18000, category: "Housing", date: new Date().toISOString() });
        const pdf = await user
            .get("/api/reports/summary.pdf")
            .buffer(true)
            .parse((r, cb) => {
                const chunks = [];
                r.on("data", (c) => chunks.push(c));
                r.on("end", () => cb(null, Buffer.concat(chunks)));
            });
        expect(pdf.status).toBe(200);
        expect(pdf.headers["content-type"]).toBe("application/pdf");
        expect(pdf.body.subarray(0, 5).toString()).toBe("%PDF-");

        expect((await user.get("/api/reports/transactions.csv?from=2026-05-01&to=2026-04-01")).status).toBe(400);
        expect((await user.get("/api/reports/transactions.csv?from=2010-01-01&to=2026-01-01")).status).toBe(400);
    });

    it("only includes the requesting user's data", async () => {
        const alice = await registerUser();
        const bob = await registerUser();
        await alice.post("/api/expense/add", { description: "ALICE-ONLY", amount: 5, category: "Other", date: new Date().toISOString() });
        const res = await bob.get("/api/reports/transactions.csv");
        expect(res.text).not.toContain("ALICE-ONLY");
    });
});
