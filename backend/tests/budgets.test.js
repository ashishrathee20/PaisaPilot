import { beforeAll, describe, expect, it } from "vitest";
import Budget from "../models/budgetModel.js";
import { registerUser } from "./helpers.js";

// Make sure the partial unique index exists before tests rely on it.
beforeAll(async () => {
    await Budget.init();
});

const now = new Date();
const thisMonth = (day) => new Date(now.getFullYear(), now.getMonth(), day, 12).toISOString();
const monthsAgo = (n, day = 10) => new Date(now.getFullYear(), now.getMonth() - n, day, 12).toISOString();
const expense = (amount, category, date = new Date().toISOString()) => ({ description: `${category} spend`, amount, category, date });

describe("budgets API", () => {
    it("creates category and overall budgets and computes progress from real expenses", async () => {
        const user = await registerUser();
        await user.post("/api/expense/add", expense(1200.1, "Food"));
        await user.post("/api/expense/add", expense(799.9, "Food"));
        await user.post("/api/expense/add", expense(3000, "Shopping"));
        await user.post("/api/expense/add", expense(9999, "Food", monthsAgo(2))); // outside period
        await user.post("/api/income/add", { description: "Salary", amount: 90000, category: "Salary", date: new Date().toISOString() });

        const food = await user.post("/api/budgets", { category: "Food", amount: 5000 });
        expect(food.status).toBe(201);
        expect(food.body.data.alertThresholds).toEqual([50, 75, 90, 100]);
        expect((await user.post("/api/budgets", { category: null, amount: 10000 })).status).toBe(201);

        const res = await user.get("/api/budgets");
        expect(res.status).toBe(200);
        const byCat = Object.fromEntries(res.body.data.map((b) => [b.category ?? "ALL", b.progress]));

        expect(byCat.Food).toMatchObject({ spent: 2000, remaining: 3000, percentUsed: 40, transactionCount: 2, state: "on_track" });
        // Overall = all expenses this month; income is never counted as spending
        expect(byCat.ALL).toMatchObject({ spent: 5000, remaining: 5000, percentUsed: 50, alertLevel: 50 });
    });

    it("flags exceeded budgets", async () => {
        const user = await registerUser();
        await user.post("/api/expense/add", expense(6000, "Shopping"));
        await user.post("/api/budgets", { category: "Shopping", amount: 5000 });
        const [b] = (await user.get("/api/budgets")).body.data;
        expect(b.progress).toMatchObject({ state: "exceeded", remaining: -1000, percentUsed: 120, alertLevel: 100 });
    });

    it("prevents duplicate live budgets but allows one per period", async () => {
        const user = await registerUser();
        expect((await user.post("/api/budgets", { category: "Food", amount: 5000 })).status).toBe(201);
        const dup = await user.post("/api/budgets", { category: "Food", amount: 7000 });
        expect(dup.status).toBe(409);
        expect(dup.body.message).toMatch(/already have a monthly budget for Food/);
        expect((await user.post("/api/budgets", { category: "Food", amount: 1500, period: "weekly" })).status).toBe(201);
    });

    it("prevents duplicates even under concurrent creates", async () => {
        const user = await registerUser();
        const results = await Promise.all(
            Array.from({ length: 5 }, () => user.post("/api/budgets", { category: "Transport", amount: 2000 })),
        );
        expect(results.filter((r) => r.status === 201)).toHaveLength(1);
        expect(results.filter((r) => r.status === 409)).toHaveLength(4);
    });

    it("updates, pauses, resumes and archives budgets", async () => {
        const user = await registerUser();
        const { body } = await user.post("/api/budgets", { category: "Food", amount: 5000 });
        const id = body.data._id;

        const updated = await user.put(`/api/budgets/${id}`, { amount: 6000, alertThresholds: [90, 80, 80] });
        expect(updated.status).toBe(200);
        expect(updated.body.data).toMatchObject({ amount: 6000, alertThresholds: [80, 90] });

        // category / period are fixed after creation (stripped, so nothing to update)
        expect((await user.put(`/api/budgets/${id}`, { category: "Shopping" })).status).toBe(400);

        expect((await user.patch(`/api/budgets/${id}/status`, { status: "paused" })).body.data.status).toBe("paused");
        const paused = (await user.get("/api/budgets")).body.data[0];
        expect(paused.progress.state).toBe("paused");
        expect((await user.patch(`/api/budgets/${id}/status`, { status: "active" })).body.data.status).toBe("active");

        expect((await user.del(`/api/budgets/${id}`)).status).toBe(200);
        expect((await user.get("/api/budgets")).body.data).toHaveLength(0);
        const all = (await user.get("/api/budgets?includeArchived=true")).body.data;
        expect(all).toHaveLength(1);
        expect(all[0]).toMatchObject({ archived: true, progress: null });

        // archiving frees the slot for a new budget on the same category
        expect((await user.post("/api/budgets", { category: "Food", amount: 4000 })).status).toBe(201);
        // archived budgets can no longer be edited
        expect((await user.put(`/api/budgets/${id}`, { amount: 1 })).status).toBe(404);
    });

    it("validates input", async () => {
        const user = await registerUser();
        for (const bad of [
            { category: "Food", amount: 0 },
            { category: "Food", amount: -100 },
            { category: "Food", amount: 500, period: "daily" },
            { category: "Food", amount: 500, alertThresholds: [0] },
            { category: "Food", amount: 500, alertThresholds: [10, 20, 30, 40, 50, 60, 70] },
            { category: "x".repeat(51), amount: 500 },
        ]) {
            expect((await user.post("/api/budgets", bad)).status, JSON.stringify(bad)).toBe(400);
        }
        expect((await user.patch("/api/budgets/not-an-id/status", { status: "paused" })).status).toBe(400);
    });

    it("isolates budgets between users", async () => {
        const alice = await registerUser();
        const bob = await registerUser();
        await alice.post("/api/expense/add", expense(4000, "Food"));
        const { body } = await alice.post("/api/budgets", { category: "Food", amount: 5000 });
        const id = body.data._id;

        expect((await bob.get("/api/budgets")).body.data).toHaveLength(0);
        expect((await bob.put(`/api/budgets/${id}`, { amount: 1 })).status).toBe(404);
        expect((await bob.patch(`/api/budgets/${id}/status`, { status: "paused" })).status).toBe(404);
        expect((await bob.del(`/api/budgets/${id}`)).status).toBe(404);

        // Bob's own Food budget doesn't count Alice's spending
        await bob.post("/api/budgets", { category: "Food", amount: 5000 });
        const [bobBudget] = (await bob.get("/api/budgets")).body.data;
        expect(bobBudget.progress.spent).toBe(0);
        expect((await alice.get("/api/budgets")).body.data[0]).toMatchObject({ amount: 5000, status: "active" });
    });

    it("suggests budgets from complete past months only", async () => {
        const user = await registerUser();
        expect((await user.get("/api/budgets/suggestions")).body.data).toMatchObject({ monthsAnalyzed: 0, suggestions: [] });

        await user.post("/api/expense/add", expense(4000, "Food", monthsAgo(1)));
        await user.post("/api/expense/add", expense(5050, "Food", monthsAgo(2)));
        await user.post("/api/expense/add", expense(1000, "Transport", monthsAgo(2)));
        await user.post("/api/expense/add", expense(99999, "Food", thisMonth(1))); // current month ignored
        await user.post("/api/expense/add", expense(99999, "Food", monthsAgo(5))); // too old

        const { data } = (await user.get("/api/budgets/suggestions")).body;
        expect(data.monthsAnalyzed).toBe(2);
        expect(data.suggestions).toEqual([
            { category: "Food", averageMonthly: 4525, suggestedAmount: 4600 },
            { category: "Transport", averageMonthly: 500, suggestedAmount: 500 },
        ]);
    });
});
