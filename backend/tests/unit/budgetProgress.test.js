import { describe, expect, it } from "vitest";
import { computeProgress, periodBounds } from "../../services/budgetService.js";

const budget = (over = {}) => ({ amount: 10000, alertThresholds: [50, 75, 90, 100], status: "active", ...over });
const paise = (rupees) => Math.round(rupees * 100);

describe("periodBounds", () => {
    it("monthly covers the whole calendar month", () => {
        const { start, end } = periodBounds("monthly", new Date(2026, 10, 28, 15));
        expect(start).toEqual(new Date(2026, 10, 1));
        expect(end).toEqual(new Date(2026, 11, 1));
    });

    it("weekly runs Sunday to Sunday, across month boundaries", () => {
        const { start, end } = periodBounds("weekly", new Date(2026, 11, 2)); // Wed 2 Dec 2026
        expect(start).toEqual(new Date(2026, 10, 29));
        expect(end).toEqual(new Date(2026, 11, 6));
    });
});

describe("computeProgress", () => {
    const nov = periodBounds("monthly", new Date(2026, 10, 15));

    it("calculates spent, remaining, percentage and daily allowance in exact paise", () => {
        const now = new Date(2026, 10, 21, 18); // day 21 of 30 -> 10 days left incl. today
        const p = computeProgress(budget(), paise(4000.1) + paise(0.2), 5, nov, now);
        expect(p.spent).toBe(4000.3);
        expect(p.remaining).toBe(5999.7);
        expect(p.percentUsed).toBe(40);
        expect(p.daysLeft).toBe(10);
        expect(p.dailyAllowance).toBe(599.97);
        expect(p.state).toBe("on_track");
        expect(p.alertLevel).toBe(null);
    });

    it("projects end-of-period spend linearly and flags a projected overspend", () => {
        const now = new Date(2026, 10, 10); // 10 of 30 days elapsed
        const p = computeProgress(budget(), paise(5000), 3, nov, now);
        expect(p.projectedSpend).toBe(15000);
        expect(p.projectedOverBy).toBe(5000);
    });

    it("does not project when too little of the period has passed", () => {
        const p = computeProgress(budget(), paise(500), 1, nov, new Date(2026, 10, 2));
        expect(p.projectedSpend).toBe(null);
        expect(p.projectedOverBy).toBe(0);
    });

    it("reports the highest threshold crossed and the right state", () => {
        const now = new Date(2026, 10, 20);
        expect(computeProgress(budget(), paise(5500), 1, nov, now)).toMatchObject({ alertLevel: 50, state: "on_track" });
        expect(computeProgress(budget(), paise(9100), 1, nov, now)).toMatchObject({ alertLevel: 90, state: "warning" });
        expect(computeProgress(budget(), paise(10000), 1, nov, now)).toMatchObject({ alertLevel: 100, state: "warning" });
        const over = computeProgress(budget(), paise(12500), 1, nov, now);
        expect(over).toMatchObject({ state: "exceeded", remaining: -2500, dailyAllowance: 0, alertLevel: 100 });
    });

    it("respects custom thresholds and silences paused budgets", () => {
        const now = new Date(2026, 10, 20);
        expect(computeProgress(budget({ alertThresholds: [80] }), paise(7900), 1, nov, now).alertLevel).toBe(null);
        expect(computeProgress(budget({ alertThresholds: [80] }), paise(8000), 1, nov, now).alertLevel).toBe(80);
        const paused = computeProgress(budget({ status: "paused" }), paise(20000), 1, nov, now);
        expect(paused).toMatchObject({ state: "paused", alertLevel: null, spent: 20000 });
    });

    it("handles the last day of the period", () => {
        const p = computeProgress(budget(), paise(9000), 1, nov, new Date(2026, 10, 30, 23));
        expect(p.daysLeft).toBe(1);
        expect(p.dailyAllowance).toBe(1000);
    });
});
