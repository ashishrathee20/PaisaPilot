import Income from "../models/incomeModel.js";
import Expense from "../models/expenseModel.js";
import Rule from "../models/recurringRuleModel.js";
import { fromPaise, toPaise } from "../utils/money.js";
import { occurrenceAt, processDueRules } from "./recurringService.js";

const DAY_MS = 24 * 60 * 60 * 1000;
// Group by calendar day/month in the server's timezone (set TZ=Asia/Kolkata in production).
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const paiseExpr = { $round: [{ $multiply: ["$amount", 100] }, 0] };
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const pct = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null);

// ------------------------------------------------------------------ overview

function facetPipeline(userId, start, end, { merchants }) {
    const month = { $dateToString: { format: "%Y-%m", date: "$date", timezone: TZ } };
    return [
        { $match: { userId, date: { $gte: start, $lte: end } } },
        {
            $facet: {
                byMonth: [{ $group: { _id: month, paise: { $sum: paiseExpr }, count: { $sum: 1 } } }],
                byMonthCategory: [{ $group: { _id: { m: month, c: "$category" }, paise: { $sum: paiseExpr } } }],
                recurringSplit: [
                    { $group: { _id: { $cond: [{ $gt: ["$recurringRuleId", null] }, "recurring", "other"] }, paise: { $sum: paiseExpr } } },
                ],
                weekday: [{ $group: { _id: { $dayOfWeek: { date: "$date", timezone: TZ } }, paise: { $sum: paiseExpr }, count: { $sum: 1 } } }],
                stats: [{ $group: { _id: null, paise: { $sum: paiseExpr }, count: { $sum: 1 }, max: { $max: "$amount" } } }],
                ...(merchants
                    ? {
                          merchants: [
                              { $group: { _id: { $toLower: { $trim: { input: "$description" } } }, label: { $first: "$description" }, paise: { $sum: paiseExpr }, count: { $sum: 1 } } },
                              { $sort: { paise: -1 } },
                              { $limit: 8 },
                          ],
                      }
                    : {}),
            },
        },
    ];
}

const sumIn = (docs, from, to) =>
    docs.filter((d) => d.date >= from && d.date <= to).reduce((a, d) => a + toPaise(d.amount), 0);

/**
 * Server-side analytics for the last `months` calendar months (including the current one).
 * Totals come from MongoDB aggregation in integer paise; nothing is computed in the browser.
 */
export async function overview(userId, { months = 12 } = {}, now = new Date()) {
    await processDueRules({ userId, now });
    // Whole of today: entries are dated at local noon, so a cutoff at the current minute
    // would hide today's transactions every morning (and disagree with the dashboard).
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    // One extra month back so the current month can be compared with the same month last year.
    const windowStart = new Date(now.getFullYear(), now.getMonth() - months, 1);
    const displayStart = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);

    const [[exp], [inc]] = await Promise.all([
        Expense.aggregate(facetPipeline(userId, windowStart, end, { merchants: true })),
        Income.aggregate(facetPipeline(userId, windowStart, end, { merchants: false })),
    ]);

    const toMap = (rows) => new Map(rows.map((r) => [r._id, r.paise]));
    const expByMonth = toMap(exp.byMonth);
    const incByMonth = toMap(inc.byMonth);

    const monthsList = [];
    for (let i = 0; i < months; i++) monthsList.push(monthKey(new Date(displayStart.getFullYear(), displayStart.getMonth() + i, 1)));
    const cashFlow = monthsList.map((m) => {
        const i = incByMonth.get(m) ?? 0;
        const e = expByMonth.get(m) ?? 0;
        return {
            month: m,
            income: fromPaise(i),
            expense: fromPaise(e),
            net: fromPaise(i - e),
            savingsRate: i > 0 ? Math.round(((i - e) / i) * 100) : null,
        };
    });

    // Category trends: top 6 categories over the displayed period, per month.
    const catTotals = new Map();
    for (const r of exp.byMonthCategory) {
        if (r._id.m < monthKey(displayStart)) continue;
        catTotals.set(r._id.c, (catTotals.get(r._id.c) ?? 0) + r.paise);
    }
    const topCategories = [...catTotals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c]) => c);
    const categoryTrends = monthsList.map((m) => {
        const row = { month: m };
        for (const c of topCategories) row[c] = fromPaise(exp.byMonthCategory.find((r) => r._id.m === m && r._id.c === c)?.paise ?? 0);
        return row;
    });

    // Fair month-over-month comparison: this month so far vs the same days of last month.
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthDays = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    const lastMonthSameDay = new Date(now.getFullYear(), now.getMonth() - 1, Math.min(now.getDate(), lastMonthDays), 23, 59, 59, 999);
    const recentExpenses = await Expense.find({ userId, date: { $gte: lastMonthStart, $lte: end } }, { amount: 1, date: 1 }).lean();
    const spentThisMonth = sumIn(recentExpenses, thisMonthStart, end);
    const spentSamePeriodLastMonth = sumIn(recentExpenses, lastMonthStart, lastMonthSameDay);
    const sameMonthLastYear = expByMonth.get(monthKey(new Date(now.getFullYear() - 1, now.getMonth(), 1)));

    const split = Object.fromEntries(exp.recurringSplit.map((r) => [r._id, r.paise]));
    const stats = exp.stats[0] ?? { paise: 0, count: 0, max: 0 };
    const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    return {
        period: { from: displayStart, to: end, months },
        cashFlow,
        categoryTrends,
        topCategories,
        topMerchants: (exp.merchants ?? []).map((m) => ({ name: m.label, amount: fromPaise(m.paise), count: m.count })),
        comparison: {
            spentThisMonth: fromPaise(spentThisMonth),
            spentSamePeriodLastMonth: fromPaise(spentSamePeriodLastMonth),
            changePercent: pct(spentThisMonth, spentSamePeriodLastMonth),
            sameMonthLastYear: sameMonthLastYear === undefined ? null : fromPaise(sameMonthLastYear),
            yearOverYearPercent: sameMonthLastYear ? pct(expByMonth.get(monthKey(now)) ?? 0, sameMonthLastYear) : null,
        },
        recurringVsDiscretionary: {
            recurring: fromPaise(split.recurring ?? 0),
            discretionary: fromPaise(split.other ?? 0),
        },
        averageExpense: stats.count ? fromPaise(Math.round(stats.paise / stats.count)) : 0,
        largestExpense: stats.max ?? 0,
        expenseCount: stats.count,
        byWeekday: DAYS.map((label, i) => {
            const r = exp.weekday.find((w) => w._id === i + 1);
            return { day: label, amount: fromPaise(r?.paise ?? 0), count: r?.count ?? 0 };
        }),
    };
}

// ------------------------------------------------------------------ forecast

/** Linear-interpolated percentile of a numeric array (p in 0..1). */
export function percentile(values, p) {
    if (!values.length) return 0;
    const s = [...values].sort((a, b) => a - b);
    const idx = (s.length - 1) * p;
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    return s[lo] + (s[hi] - s[lo]) * (idx - lo);
}

/**
 * Pure projection (exported for tests). Money in integer paise.
 * - weeklyTotals: recent non-recurring spending per week (oldest..newest)
 * - recurring: future occurrences [{ date, type, paise }]
 * Expected path uses the median week; the range uses the 20th/80th percentile weeks.
 */
/**
 * Enough history = at least 4 weeks, and at least half of them (and no fewer than 4) with
 * some spending. Otherwise a sparse log (e.g. 3 entries in 2 months) would produce a
 * median week of ₹0 and a meaninglessly optimistic forecast.
 */
export function hasEnoughHistory(weeklyTotals) {
    const active = weeklyTotals.filter((w) => w > 0).length;
    return weeklyTotals.length >= 4 && active >= Math.max(4, Math.ceil(weeklyTotals.length / 2));
}

export function buildForecast({ startPaise, weeklyTotals, recurring, horizon, today }) {
    const enoughHistory = hasEnoughHistory(weeklyTotals);
    const medianWeek = enoughHistory ? percentile(weeklyTotals, 0.5) : 0;
    const lowWeek = enoughHistory ? percentile(weeklyTotals, 0.2) : 0; // lighter spending -> higher balance
    const highWeek = enoughHistory ? percentile(weeklyTotals, 0.8) : 0;

    const end = new Date(today.getTime() + horizon * DAY_MS);
    const upcoming = recurring.filter((r) => r.date > today && r.date <= new Date(end.getTime() + DAY_MS - 1)).sort((a, b) => a.date - b.date);

    const series = [];
    let recurringNet = 0;
    let j = 0;
    for (let d = 1; d <= horizon; d++) {
        const dayEnd = new Date(today.getTime() + (d + 1) * DAY_MS - 1);
        while (j < upcoming.length && upcoming[j].date <= dayEnd) {
            recurringNet += upcoming[j].type === "income" ? upcoming[j].paise : -upcoming[j].paise;
            j++;
        }
        const date = new Date(today.getTime() + d * DAY_MS);
        series.push({
            date,
            expected: fromPaise(Math.round(startPaise + recurringNet - (medianWeek / 7) * d)),
            low: fromPaise(Math.round(startPaise + recurringNet - (highWeek / 7) * d)),
            high: fromPaise(Math.round(startPaise + recurringNet - (lowWeek / 7) * d)),
        });
    }

    const sumType = (t) => upcoming.filter((r) => r.type === t).reduce((a, r) => a + r.paise, 0);
    const last = series[series.length - 1];
    return {
        enoughHistory,
        series,
        endBalance: { expected: last.expected, low: last.low, high: last.high },
        components: {
            recurringIncome: fromPaise(sumType("income")),
            recurringExpenses: fromPaise(sumType("expense")),
            discretionary: {
                expected: fromPaise(Math.round((medianWeek / 7) * horizon)),
                low: fromPaise(Math.round((lowWeek / 7) * horizon)),
                high: fromPaise(Math.round((highWeek / 7) * horizon)),
                typicalWeek: fromPaise(Math.round(medianWeek)),
            },
        },
        upcoming: upcoming.slice(0, 20).map((r) => ({ ...r, amount: fromPaise(r.paise), paise: undefined })),
    };
}

function weeklyTotalsBefore(expenses, cutoff, maxWeeks, firstDate) {
    const totals = [];
    for (let w = 0; w < maxWeeks; w++) {
        const to = new Date(cutoff.getTime() - w * 7 * DAY_MS);
        const from = new Date(to.getTime() - 7 * DAY_MS);
        if (from < startOfDay(firstDate)) break; // don't count weeks before the user started tracking
        totals.unshift(expenses.filter((e) => e.date >= from && e.date < to).reduce((a, e) => a + toPaise(e.amount), 0));
    }
    return totals;
}

export async function forecast(userId, { horizon = 30 } = {}, now = new Date()) {
    await processDueRules({ userId, now });
    const today = startOfDay(now);
    const HISTORY_WEEKS = 12;
    const historyStart = new Date(today.getTime() - (HISTORY_WEEKS + 4) * 7 * DAY_MS);

    const [incAll, expAll, firstExpense, recentExpenses, recentIncome, rules] = await Promise.all([
        Income.aggregate([{ $match: { userId } }, { $group: { _id: null, paise: { $sum: paiseExpr } } }]),
        Expense.aggregate([{ $match: { userId } }, { $group: { _id: null, paise: { $sum: paiseExpr } } }]),
        Expense.findOne({ userId, recurringRuleId: { $exists: false } }, { date: 1 }).sort({ date: 1 }).lean(),
        Expense.find({ userId, recurringRuleId: { $exists: false }, date: { $gte: historyStart, $lt: today } }, { amount: 1, date: 1 }).lean(),
        Income.find({ userId, recurringRuleId: { $exists: false }, date: { $gte: new Date(today.getTime() - 90 * DAY_MS) } }, { amount: 1 }).lean(),
        Rule.find({ userId, status: "active" }).lean(),
    ]);

    const startPaise = (incAll[0]?.paise ?? 0) - (expAll[0]?.paise ?? 0);
    const firstDate = firstExpense?.date ?? today;
    const weeklyTotals = weeklyTotalsBefore(recentExpenses, today, HISTORY_WEEKS, firstDate);

    // Known future items from active recurring rules.
    const horizonEnd = new Date(today.getTime() + (horizon + 1) * DAY_MS);
    const recurring = [];
    for (const r of rules) {
        for (let k = r.nextIndex; k < r.nextIndex + 400; k++) {
            const date = occurrenceAt(r.startDate, r.frequency, k);
            if (date > horizonEnd || (r.endDate && date > new Date(r.endDate))) break;
            recurring.push({ date, type: r.type, paise: toPaise(r.amount), description: r.description });
        }
    }

    const result = buildForecast({ startPaise, weeklyTotals, recurring, horizon, today });

    // Back-test: predict the last 4 weeks using only the weeks before them, then compare.
    let backtest = null;
    const backtestCut = new Date(today.getTime() - 28 * DAY_MS);
    const before = weeklyTotalsBefore(recentExpenses, backtestCut, HISTORY_WEEKS, firstDate);
    if (hasEnoughHistory(before)) {
        const predicted = Math.round(percentile(before, 0.5) * 4);
        const actual = recentExpenses.filter((e) => e.date >= backtestCut && e.date < today).reduce((a, e) => a + toPaise(e.amount), 0);
        backtest = {
            period: { from: backtestCut, to: today },
            predicted: fromPaise(predicted),
            actual: fromPaise(actual),
            errorPercent: actual > 0 ? Math.round((Math.abs(predicted - actual) / actual) * 100) : null,
        };
    }

    const irregularIncomeMonthly = fromPaise(Math.round(recentIncome.reduce((a, i) => a + toPaise(i.amount), 0) / 3));
    const assumptions = [
        "Starting point is your all-time income minus expenses recorded in PaisaPilot (not a bank balance).",
        `Recurring income and expenses are added on their scheduled dates (${rules.length} active rule${rules.length === 1 ? "" : "s"}).`,
        result.enoughHistory
            ? `Everyday spending uses your median week over the last ${weeklyTotals.length} weeks (${fromPaise(Math.round(percentile(weeklyTotals, 0.5)))} per week); the range uses your lighter (20th percentile) and heavier (80th percentile) weeks.`
            : "Everyday spending isn't projected yet: it needs at least 4 weeks of history, with spending recorded in most of them.",
        "One-off and irregular income (freelance, refunds, sales) isn't counted, so the projection errs on the cautious side.",
    ];

    return {
        horizon,
        startBalance: fromPaise(startPaise),
        weeksAnalyzed: weeklyTotals.length,
        irregularIncomeMonthly,
        backtest,
        assumptions,
        ...result,
    };
}
