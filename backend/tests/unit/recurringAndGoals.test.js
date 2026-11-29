import { describe, expect, it } from "vitest";
import { monthlyEquivalentPaise, occurrenceAt } from "../../services/recurringService.js";
import { computeGoalProgress } from "../../services/goalService.js";

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

describe("occurrenceAt", () => {
    it("handles daily and weekly schedules", () => {
        const start = new Date(2026, 0, 30, 12);
        expect(ymd(occurrenceAt(start, "daily", 3))).toBe("2026-02-02");
        expect(ymd(occurrenceAt(start, "weekly", 2))).toBe("2026-02-13");
    });

    it("keeps the anchor day for monthly rules and clamps short months without drifting", () => {
        const start = new Date(2026, 0, 31, 12); // 31 Jan
        expect([0, 1, 2, 3].map((k) => ymd(occurrenceAt(start, "monthly", k)))).toEqual([
            "2026-01-31",
            "2026-02-28",
            "2026-03-31", // back to the 31st, not stuck on the 28th
            "2026-04-30",
        ]);
        expect(ymd(occurrenceAt(new Date(2027, 11, 31, 12), "monthly", 2))).toBe("2028-02-29"); // leap year
    });

    it("handles yearly rules on 29 Feb", () => {
        const start = new Date(2028, 1, 29, 12);
        expect(ymd(occurrenceAt(start, "yearly", 1))).toBe("2029-02-28");
        expect(ymd(occurrenceAt(start, "yearly", 4))).toBe("2032-02-29");
    });

    it("always lands at local noon", () => {
        expect(occurrenceAt(new Date(2026, 5, 15, 23, 50), "monthly", 1).getHours()).toBe(12);
    });

    it("converts commitments to a monthly equivalent in paise", () => {
        expect(monthlyEquivalentPaise(1200, "yearly")).toBe(10000);
        expect(monthlyEquivalentPaise(100, "weekly")).toBe(43333);
        expect(monthlyEquivalentPaise(499, "monthly")).toBe(49900);
    });
});

describe("computeGoalProgress", () => {
    const now = new Date(2026, 10, 15, 12);
    const goal = (over = {}) => ({ targetAmount: 100000, targetDate: null, contributions: [], ...over });

    it("sums contributions in exact paise", () => {
        const p = computeGoalProgress(goal({ contributions: [{ amount: 0.1, date: now }, { amount: 0.2, date: now }] }), now);
        expect(p.saved).toBe(0.3);
        expect(p.remaining).toBe(99999.7);
    });

    it("computes what's needed per month to hit the target date", () => {
        const p = computeGoalProgress(
            goal({ targetDate: new Date(2027, 4, 15), contributions: [{ amount: 40000, date: now }] }),
            now,
        );
        expect(p.monthsLeft).toBe(6);
        expect(p.requiredMonthly).toBe(10000);
    });

    it("estimates completion only with enough recent history", () => {
        const one = computeGoalProgress(goal({ contributions: [{ amount: 5000, date: new Date(2026, 10, 1) }] }), now);
        expect(one.estimatedCompletion).toBe(null);

        // 10,000 per month for 3 months -> 70,000 left -> about 7 more months
        const steady = computeGoalProgress(
            goal({
                targetDate: new Date(2027, 2, 1),
                contributions: [
                    { amount: 10000, date: new Date(2026, 7, 15) },
                    { amount: 10000, date: new Date(2026, 8, 15) },
                    { amount: 10000, date: new Date(2026, 9, 15) },
                ],
            }),
            now,
        );
        expect(steady.monthlyPace).toBeGreaterThan(9000);
        expect(steady.monthlyPace).toBeLessThan(11000);
        const monthsToGo = (steady.estimatedCompletion - now) / (30.44 * 24 * 60 * 60 * 1000);
        expect(monthsToGo).toBeGreaterThan(6);
        expect(monthsToGo).toBeLessThan(8.5);
        expect(steady.onTrack).toBe(false); // target is only ~3.5 months away
    });

    it("marks achieved goals and caps percent at 100", () => {
        const p = computeGoalProgress(goal({ targetAmount: 1000, contributions: [{ amount: 1500, date: now }] }), now);
        expect(p).toMatchObject({ achieved: true, percent: 100, remaining: 0, onTrack: true, requiredMonthly: null });
    });
});
