import { beforeAll, describe, expect, it } from "vitest";
import Income from "../models/incomeModel.js";
import Expense from "../models/expenseModel.js";
import Rule from "../models/recurringRuleModel.js";
import { processDueRules, setRuleStatus } from "../services/recurringService.js";
import { registerUser } from "./helpers.js";

beforeAll(async () => {
    await Promise.all([Income.init(), Expense.init(), Rule.init()]); // unique indexes in place
});

const today = new Date();
const daysAgo = (n) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - n, 9).toISOString();
const rule = (over = {}) => ({
    type: "expense",
    description: "Netflix",
    amount: 649,
    category: "Entertainment",
    frequency: "weekly",
    startDate: daysAgo(15), // occurrences 15, 8 and 1 days ago are due
    ...over,
});

describe("recurring rules API", () => {
    it("backfills due occurrences into expenses and reports upcoming dates", async () => {
        const user = await registerUser();
        const res = await user.post("/api/recurring", rule());
        expect(res.status).toBe(201);
        expect(res.body.data.generatedCount).toBe(3);
        expect(res.body.data.upcoming).toHaveLength(3);
        expect(new Date(res.body.data.upcoming[0]) > new Date()).toBe(true);

        const expenses = (await user.get("/api/expense/get")).body;
        expect(expenses).toHaveLength(3);
        expect(expenses.every((e) => e.description === "Netflix" && e.amount === 649 && e.recurringRuleId)).toBe(true);

        const list = (await user.get("/api/recurring")).body.data;
        expect(list.summary.activeCount).toBe(1);
        expect(list.summary.monthlyExpenses).toBe(2812.33); // 649 * 52 / 12
    });

    it("never duplicates entries, even when generation runs concurrently", async () => {
        const user = await registerUser();
        // Insert the rule directly so nothing has been generated yet.
        await Rule.create({
            userId: user.id,
            ...rule({ frequency: "daily", startDate: daysAgo(9) }),
            startDate: new Date(daysAgo(9)),
            nextRunDate: new Date(daysAgo(9)),
        });
        await Promise.all(Array.from({ length: 6 }, () => processDueRules({ userId: user.id })));
        await processDueRules({ userId: user.id });
        await user.get("/api/expense/get"); // the read path also triggers generation

        const expenses = (await user.get("/api/expense/get")).body;
        expect(expenses).toHaveLength(10); // 9 days ago .. today, exactly once each
        expect(new Set(expenses.map((e) => e.occurrenceDate)).size).toBe(10);
    });

    it("pauses, resumes without backfilling the paused period, and cancels", async () => {
        const user = await registerUser();
        const { body } = await user.post("/api/recurring", rule({ frequency: "daily", startDate: daysAgo(0) }));
        const id = body.data._id;
        expect((await user.get("/api/expense/get")).body).toHaveLength(1);

        expect((await user.patch(`/api/recurring/${id}/status`, { status: "paused" })).body.data.status).toBe("paused");

        // Move the clock 5 days forward while paused.
        const later = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 5, 15);
        await processDueRules({ userId: user.id, now: later });
        expect(await Expense.countDocuments({ userId: user.id })).toBe(1); // nothing while paused

        const resumed = await setRuleStatus(user.id, id, "active", later);
        expect(resumed.status).toBe("active");
        await processDueRules({ userId: user.id, now: later });
        // Only the occurrence on the resume day is added, not the 4 missed days.
        expect(await Expense.countDocuments({ userId: user.id })).toBe(2);

        expect((await user.patch(`/api/recurring/${id}/status`, { status: "cancelled" })).status).toBe(200);
        expect((await user.get("/api/recurring")).body.data.rules).toHaveLength(0);
        expect((await user.put(`/api/recurring/${id}`, { amount: 1 })).status).toBe(404);
    });

    it("stops at the end date and marks the rule completed", async () => {
        const user = await registerUser();
        const { body } = await user.post("/api/recurring", rule({ frequency: "daily", startDate: daysAgo(10), endDate: daysAgo(7) }));
        expect(body.data.status).toBe("completed");
        expect((await user.get("/api/expense/get")).body).toHaveLength(4);
    });

    it("writes income rules into income and applies edits to future entries only", async () => {
        const user = await registerUser();
        const { body } = await user.post("/api/recurring", rule({ type: "income", description: "Salary", amount: 65000, category: "Salary", frequency: "monthly", startDate: daysAgo(0) }));
        expect((await user.get("/api/income/get")).body).toHaveLength(1);
        const updated = await user.put(`/api/recurring/${body.data._id}`, { amount: 70000 });
        expect(updated.body.data.amount).toBe(70000);
        expect((await user.get("/api/income/get")).body[0].amount).toBe(65000); // past entry unchanged
    });

    it("validates input", async () => {
        const user = await registerUser();
        for (const bad of [
            rule({ frequency: "hourly" }),
            rule({ amount: 0 }),
            rule({ type: "transfer" }),
            rule({ startDate: daysAgo(1), endDate: daysAgo(5) }),
            rule({ description: "" }),
        ]) {
            expect((await user.post("/api/recurring", bad)).status, JSON.stringify(bad)).toBe(400);
        }
    });

    it("isolates rules between users", async () => {
        const alice = await registerUser();
        const bob = await registerUser();
        const { body } = await alice.post("/api/recurring", rule());
        const id = body.data._id;
        expect((await bob.get("/api/recurring")).body.data.rules).toHaveLength(0);
        expect((await bob.get("/api/expense/get")).body).toHaveLength(0);
        expect((await bob.put(`/api/recurring/${id}`, { amount: 1 })).status).toBe(404);
        expect((await bob.patch(`/api/recurring/${id}/status`, { status: "paused" })).status).toBe(404);
        expect((await alice.get("/api/recurring")).body.data.rules[0].status).toBe("active");
    });
});
