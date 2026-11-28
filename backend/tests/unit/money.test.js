import { describe, expect, it } from "vitest";
import { averageRupees, percentOf, roundRupees, sumRupees, toPaise } from "../../utils/money.js";
import getDateRange from "../../utils/dateFilter.js";

describe("money utils", () => {
    it("sums without floating-point drift", () => {
        // Plain JS: 0.1 + 0.2 === 0.30000000000000004
        expect(sumRupees([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3);
        expect(sumRupees(Array.from({ length: 10 }, () => ({ amount: 0.1 })))).toBe(1);
    });

    it("rounds to whole paise", () => {
        expect(roundRupees(10.005)).toBe(10.01);
        expect(roundRupees(99.994)).toBe(99.99);
        expect(toPaise(1234.56)).toBe(123456);
    });

    it("averages and handles empty lists", () => {
        expect(averageRupees([])).toBe(0);
        expect(averageRupees([{ amount: 10 }, { amount: 20 }, { amount: 30.01 }])).toBe(20);
    });

    it("computes percentages safely", () => {
        expect(percentOf(25, 100)).toBe(25);
        expect(percentOf(10, 0)).toBe(0);
    });
});

describe("getDateRange", () => {
    const now = new Date(2026, 10, 28, 15, 30); // Sat 28 Nov 2026, 15:30

    it("starts weekly ranges at midnight on Sunday", () => {
        const { start } = getDateRange("weekly", now);
        expect(start).toEqual(new Date(2026, 10, 22, 0, 0, 0, 0));
    });

    it("handles daily, monthly and yearly ranges", () => {
        expect(getDateRange("daily", now).start).toEqual(new Date(2026, 10, 28));
        expect(getDateRange("monthly", now).start).toEqual(new Date(2026, 10, 1));
        expect(getDateRange("yearly", now).start).toEqual(new Date(2026, 0, 1));
        expect(getDateRange("unknown", now).start).toEqual(new Date(2026, 10, 1));
    });
});
