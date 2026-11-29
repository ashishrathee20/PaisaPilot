import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import Expense from "../models/expenseModel.js";
import Income from "../models/incomeModel.js";
import { buildForecast, percentile } from "../services/analyticsService.js";
import { registerUser } from "./helpers.js";

const DAY = 24 * 60 * 60 * 1000;
const today = new Date();
const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
const dayOffset = (n, hour = 13) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n, hour);

describe("forecast maths", () => {
    it("interpolates percentiles", () => {
        expect(percentile([10, 20, 30, 40, 50], 0.5)).toBe(30);
        expect(percentile([10, 20, 30, 40], 0.5)).toBe(25);
        expect(percentile([10, 20, 30, 40, 50], 0.2)).toBe(18);
        expect(percentile([], 0.5)).toBe(0);
    });

    it("projects recurring items on their dates plus median everyday spending, with a range", () => {
        const f = buildForecast({
            startPaise: 5000000, // ₹50,000
            weeklyTotals: [60000, 70000, 70000, 80000, 70000], // ₹600–800/week, median ₹700
            recurring: [
                { date: new Date(todayStart.getTime() + 5 * DAY + 12 * 3600e3), type: "expense", paise: 1800000 },
                { date: new Date(todayStart.getTime() + 10 * DAY + 12 * 3600e3), type: "income", paise: 6500000 },
                { date: new Date(todayStart.getTime() + 45 * DAY), type: "expense", paise: 999900 }, // beyond horizon
            ],
            horizon: 28,
            today: todayStart,
        });
        expect(f.enoughHistory).toBe(true);
        expect(f.series).toHaveLength(28);
        expect(f.components).toMatchObject({ recurringIncome: 65000, recurringExpenses: 18000 });
        expect(f.components.discretionary.expected).toBe(2800); // 700/week * 4 weeks
        expect(f.endBalance.expected).toBe(50000 - 18000 + 65000 - 2800);
        expect(f.endBalance.low).toBeLessThan(f.endBalance.expected);
        expect(f.endBalance.high).toBeGreaterThan(f.endBalance.expected);
        // The rent drop appears on day 5, not before.
        expect(f.series[3].expected).toBeGreaterThan(f.series[4].expected + 17000);
    });

    it("treats a sparse log as not enough history", () => {
        // 8 weeks but spending recorded in only 3 of them
        const f = buildForecast({ startPaise: 100000, weeklyTotals: [0, 0, 500000, 0, 0, 300000, 0, 100000], recurring: [], horizon: 30, today: todayStart });
        expect(f.enoughHistory).toBe(false);
        expect(f.components.discretionary.expected).toBe(0);
    });

    it("doesn't project everyday spending without 4 weeks of history", () => {
        const f = buildForecast({ startPaise: 100000, weeklyTotals: [5000, 6000], recurring: [], horizon: 30, today: todayStart });
        expect(f.enoughHistory).toBe(false);
        expect(f.components.discretionary.expected).toBe(0);
        expect(f.endBalance.expected).toBe(1000);
    });
});

describe("analytics API", () => {
    it("forecasts from real history and recurring rules, and back-tests itself", async () => {
        const user = await registerUser();
        const userId = new mongoose.Types.ObjectId(user.id);
        await Income.create({ userId, description: "Savings so far", amount: 50000, category: "Other", date: dayOffset(-71) });
        // ₹100 every day for the last 70 days -> ₹700 every week.
        await Expense.insertMany(Array.from({ length: 70 }, (_, i) => ({ userId, description: "Daily spend", amount: 100, category: "Food", date: dayOffset(-(i + 1)) })));
        await user.post("/api/recurring", {
            type: "expense", description: "Rent", amount: 18000, category: "Housing", frequency: "monthly", startDate: dayOffset(5, 12).toISOString(),
        });

        const res = await user.get("/api/analytics/forecast?horizon=30");
        expect(res.status).toBe(200);
        const f = res.body.data;
        expect(f.startBalance).toBe(43000); // 50,000 - 70 x 100
        expect(f.weeksAnalyzed).toBe(10);
        expect(f.components.discretionary.typicalWeek).toBe(700);
        expect(f.components.recurringExpenses).toBe(18000);
        expect(f.endBalance.expected).toBe(43000 - 18000 - 3000);
        expect(f.backtest).toMatchObject({ predicted: 2800, actual: 2800, errorPercent: 0 });
        expect(f.assumptions.length).toBeGreaterThanOrEqual(3);

        const f90 = (await user.get("/api/analytics/forecast?horizon=90")).body.data;
        expect(f90.series).toHaveLength(90);
        expect(f90.components.recurringExpenses).toBe(54000); // three rent payments
    });

    it("says so when there isn't enough history", async () => {
        const user = await registerUser();
        await user.post("/api/expense/add", { description: "Lunch", amount: 250, category: "Food", date: dayOffset(-2).toISOString() });
        const f = (await user.get("/api/analytics/forecast")).body.data;
        expect(f.enoughHistory).toBe(false);
        expect(f.backtest).toBe(null);
        expect(f.assumptions.join(" ")).toMatch(/at least 4 weeks of history/);
    });

    it("aggregates cash flow, categories, merchants and comparisons on the server", async () => {
        const user = await registerUser();
        const userId = new mongoose.Types.ObjectId(user.id);
        const thisMonth = (day) => new Date(today.getFullYear(), today.getMonth(), day, 12);
        const lastMonth = (day) => new Date(today.getFullYear(), today.getMonth() - 1, day, 12);
        await Income.insertMany([
            { userId, description: "Salary", amount: 60000, category: "Salary", date: thisMonth(1) },
            { userId, description: "Salary", amount: 60000, category: "Salary", date: lastMonth(1) },
        ]);
        await Expense.insertMany([
            { userId, description: "Swiggy", amount: 400.5, category: "Food", date: thisMonth(1) },
            { userId, description: "swiggy ", amount: 99.5, category: "Food", date: thisMonth(1) },
            { userId, description: "Amazon", amount: 1400, category: "Shopping", date: thisMonth(1) },
            { userId, description: "Swiggy", amount: 1000, category: "Food", date: lastMonth(1) },
        ]);

        const res = await user.get("/api/analytics/overview?months=6");
        expect(res.status).toBe(200);
        const o = res.body.data;
        expect(o.cashFlow).toHaveLength(6);
        expect(o.cashFlow.at(-1)).toMatchObject({ income: 60000, expense: 1900, net: 58100, savingsRate: 97 });
        expect(o.cashFlow.at(-2)).toMatchObject({ income: 60000, expense: 1000 });
        expect(o.topCategories).toEqual(["Food", "Shopping"]); // 1,500 vs 1,400 over the period
        expect(o.topMerchants[0]).toMatchObject({ amount: 1500, count: 3 }); // "Swiggy"/"swiggy " grouped
        expect(o.comparison).toMatchObject({ spentThisMonth: 1900, spentSamePeriodLastMonth: 1000, changePercent: 90 });
        expect(o.recurringVsDiscretionary).toEqual({ recurring: 0, discretionary: 2900 });
        expect(o.averageExpense).toBe(725);
        expect(o.byWeekday).toHaveLength(7);
    });

    it("counts everything dated today, even later than the current time", async () => {
        const user = await registerUser();
        const userId = new mongoose.Types.ObjectId(user.id);
        const lateTonight = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 30);
        await Expense.insertMany([
            { userId, description: "Dinner", amount: 750, category: "Food", date: lateTonight },
            { userId, description: "Tomorrow", amount: 999, category: "Food", date: dayOffset(1) },
        ]);
        const o = (await user.get("/api/analytics/overview?months=3")).body.data;
        expect(o.comparison.spentThisMonth).toBe(750); // tonight counts, tomorrow doesn't
        expect(o.cashFlow.at(-1).expense).toBe(750);
    });

    it("validates parameters and isolates users", async () => {
        const alice = await registerUser();
        const bob = await registerUser();
        expect((await alice.get("/api/analytics/forecast?horizon=45")).status).toBe(400);
        expect((await alice.get("/api/analytics/overview?months=100")).status).toBe(400);
        await alice.post("/api/expense/add", { description: "ALICE", amount: 999, category: "Food", date: new Date().toISOString() });
        const o = (await bob.get("/api/analytics/overview")).body.data;
        expect(o.expenseCount).toBe(0);
        expect(o.topMerchants).toHaveLength(0);
        expect((await bob.get("/api/analytics/forecast")).body.data.startBalance).toBe(0);
    });
});
