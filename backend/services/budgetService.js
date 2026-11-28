import Budget from "../models/budgetModel.js";
import Expense from "../models/expenseModel.js";
import { conflict, notFound } from "../lib/errors.js";
import { fromPaise } from "../utils/money.js";

const DAY_MS = 24 * 60 * 60 * 1000;
// Periods are calendar weeks/months in the server's timezone. Set TZ (e.g. TZ=Asia/Kolkata)
// in production so boundaries match your users. Per-user timezones are on the roadmap.
const SERVER_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
// Fewer elapsed days than this and a spending projection is too noisy to show.
const MIN_DAYS_FOR_PROJECTION = 3;

/** Start (inclusive) and end (exclusive) of the period containing `now`, in server local time. */
export function periodBounds(period, now = new Date()) {
    if (period === "weekly") {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
        const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
        return { start, end };
    }
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return { start, end };
}

const dayCount = (from, to) => Math.round((to - from) / DAY_MS);

/**
 * Expense totals in integer paise for one period, grouped by category.
 * Done in a single aggregation so the work happens in MongoDB, not in Node.
 */
async function spendByCategory(userId, { start, end }) {
    const rows = await Expense.aggregate([
        { $match: { userId, date: { $gte: start, $lt: end } } },
        {
            $group: {
                _id: "$category",
                paise: { $sum: { $round: [{ $multiply: ["$amount", 100] }, 0] } },
                count: { $sum: 1 },
            },
        },
    ]);
    const byCategory = new Map(rows.map((r) => [r._id, { paise: r.paise, count: r.count }]));
    const total = rows.reduce((acc, r) => ({ paise: acc.paise + r.paise, count: acc.count + r.count }), { paise: 0, count: 0 });
    return { byCategory, total };
}

/**
 * Pure calculation of a budget's progress. Exported for unit tests.
 * All money math is in integer paise; values are converted to rupees only for output.
 */
export function computeProgress(budget, spentPaise, transactionCount, bounds, now = new Date()) {
    const limitPaise = Math.round(budget.amount * 100);
    const remainingPaise = limitPaise - spentPaise;
    const percentUsed = limitPaise === 0 ? 0 : Math.round((spentPaise / limitPaise) * 1000) / 10;

    const totalDays = dayCount(bounds.start, bounds.end);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const elapsedDays = Math.min(totalDays, dayCount(bounds.start, today) + 1); // includes today
    const daysLeft = totalDays - elapsedDays + 1; // includes today

    // How much can be spent per remaining day (including today) and stay within budget.
    const dailyAllowancePaise = remainingPaise > 0 ? Math.floor(remainingPaise / daysLeft) : 0;

    // Linear projection of end-of-period spend. Clearly an estimate, and only shown
    // once enough of the period has passed for it to mean something.
    const projectedPaise =
        elapsedDays >= MIN_DAYS_FOR_PROJECTION ? Math.round((spentPaise / elapsedDays) * totalDays) : null;

    const thresholdsReached = (budget.alertThresholds ?? []).filter((t) => percentUsed >= t);
    let state = "on_track";
    if (budget.status === "paused") state = "paused";
    else if (spentPaise > limitPaise) state = "exceeded";
    else if (thresholdsReached.length > 0 && Math.max(...thresholdsReached) >= 75) state = "warning";

    return {
        periodStart: bounds.start,
        periodEnd: bounds.end,
        spent: fromPaise(spentPaise),
        remaining: fromPaise(remainingPaise),
        percentUsed,
        transactionCount,
        daysLeft,
        elapsedDays,
        totalDays,
        dailyAllowance: fromPaise(dailyAllowancePaise),
        projectedSpend: projectedPaise === null ? null : fromPaise(projectedPaise),
        projectedOverBy:
            projectedPaise !== null && projectedPaise > limitPaise ? fromPaise(projectedPaise - limitPaise) : 0,
        thresholdsReached,
        // The highest threshold crossed is the one the UI should alert on.
        alertLevel: budget.status === "paused" || thresholdsReached.length === 0 ? null : Math.max(...thresholdsReached),
        state,
    };
}

export async function listBudgets(userId, { includeArchived = false } = {}, now = new Date()) {
    const filter = { userId, ...(includeArchived ? {} : { archived: false }) };
    const budgets = await Budget.find(filter).sort({ archived: 1, period: 1, category: 1 }).lean();

    // One aggregation per distinct period (at most two), not one per budget.
    const periods = [...new Set(budgets.filter((b) => !b.archived).map((b) => b.period))];
    const spendByPeriod = new Map();
    await Promise.all(
        periods.map(async (period) => {
            const bounds = periodBounds(period, now);
            spendByPeriod.set(period, { bounds, ...(await spendByCategory(userId, bounds)) });
        }),
    );

    return budgets.map((b) => {
        if (b.archived) return { ...b, progress: null };
        const s = spendByPeriod.get(b.period);
        const spent = b.category === null ? s.total : s.byCategory.get(b.category) ?? { paise: 0, count: 0 };
        return { ...b, progress: computeProgress(b, spent.paise, spent.count, s.bounds, now) };
    });
}

export async function createBudget(userId, data) {
    try {
        return await Budget.create({ ...data, userId });
    } catch (err) {
        if (err.code === 11000) {
            throw conflict(
                data.category
                    ? `You already have a ${data.period} budget for ${data.category}.`
                    : `You already have an overall ${data.period} budget.`,
            );
        }
        throw err;
    }
}

async function findOwned(userId, id) {
    const budget = await Budget.findOne({ _id: id, userId, archived: false });
    if (!budget) throw notFound("Budget not found");
    return budget;
}

export async function updateBudget(userId, id, data) {
    const budget = await findOwned(userId, id);
    Object.assign(budget, data);
    return budget.save();
}

export async function setBudgetStatus(userId, id, status) {
    const budget = await findOwned(userId, id);
    budget.status = status;
    return budget.save();
}

// Soft delete: archived budgets keep their history and free the slot for a new budget.
export async function archiveBudget(userId, id) {
    const budget = await findOwned(userId, id);
    budget.archived = true;
    budget.archivedAt = new Date();
    return budget.save();
}

/**
 * Suggests a monthly budget per category from the last three *complete* months of
 * real spending. Months with no expenses at all are treated as missing data, not zero.
 */
export async function suggestBudgets(userId, now = new Date()) {
    const end = new Date(now.getFullYear(), now.getMonth(), 1);
    const start = new Date(now.getFullYear(), now.getMonth() - 3, 1);

    const rows = await Expense.aggregate([
        { $match: { userId, date: { $gte: start, $lt: end } } },
        {
            $group: {
                // Group by month in the server's timezone, matching periodBounds(); MongoDB
                // defaults to UTC, which would shift late-night expenses into the wrong month.
                _id: {
                    category: "$category",
                    y: { $year: { date: "$date", timezone: SERVER_TZ } },
                    m: { $month: { date: "$date", timezone: SERVER_TZ } },
                },
                paise: { $sum: { $round: [{ $multiply: ["$amount", 100] }, 0] } },
            },
        },
    ]);

    const monthsWithData = new Set(rows.map((r) => `${r._id.y}-${r._id.m}`)).size;
    if (monthsWithData === 0) {
        return { monthsAnalyzed: 0, basedOn: null, suggestions: [] };
    }

    const perCategory = new Map();
    for (const r of rows) perCategory.set(r._id.category, (perCategory.get(r._id.category) ?? 0) + r.paise);

    const suggestions = [...perCategory.entries()]
        .map(([category, paise]) => {
            const averagePaise = Math.round(paise / monthsWithData);
            // Round up to the next ₹100 so the suggestion is a practical, slightly generous limit.
            const suggestedPaise = Math.ceil(averagePaise / 10000) * 10000;
            return { category, averageMonthly: fromPaise(averagePaise), suggestedAmount: fromPaise(suggestedPaise) };
        })
        .sort((a, b) => b.averageMonthly - a.averageMonthly);

    return {
        monthsAnalyzed: monthsWithData,
        basedOn: { from: start, to: end },
        suggestions,
    };
}
