import Goal from "../models/goalModel.js";
import { notFound } from "../lib/errors.js";
import { fromPaise, toPaise } from "../utils/money.js";

const DAY_MS = 24 * 60 * 60 * 1000;
// Pace is estimated from recent contributions only, and only with enough history.
const PACE_WINDOW_DAYS = 180;
const MIN_CONTRIBUTIONS_FOR_ESTIMATE = 2;
const MIN_SPAN_DAYS_FOR_ESTIMATE = 14;

const monthsBetween = (from, to) =>
    (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth()) + (to.getDate() >= from.getDate() ? 0 : -1);

/** Pure progress calculation (exported for unit tests). All money in integer paise. */
export function computeGoalProgress(goal, now = new Date()) {
    const targetPaise = toPaise(goal.targetAmount);
    const contributions = [...(goal.contributions ?? [])].sort((a, b) => new Date(a.date) - new Date(b.date));
    const savedPaise = contributions.reduce((acc, c) => acc + toPaise(c.amount), 0);
    const remainingPaise = Math.max(0, targetPaise - savedPaise);
    const percent = targetPaise === 0 ? 0 : Math.min(100, Math.round((savedPaise / targetPaise) * 1000) / 10);
    const achieved = savedPaise >= targetPaise;

    // Needed per month to reach the target by the target date.
    let requiredMonthly = null;
    let monthsLeft = null;
    if (goal.targetDate && !achieved) {
        monthsLeft = Math.max(0, monthsBetween(now, new Date(goal.targetDate)));
        requiredMonthly = monthsLeft > 0 ? fromPaise(Math.ceil(remainingPaise / monthsLeft)) : fromPaise(remainingPaise);
    }

    // Estimated completion date from the recent saving pace (an estimate, not a promise).
    let estimatedCompletion = null;
    let monthlyPace = null;
    const windowStart = new Date(now.getTime() - PACE_WINDOW_DAYS * DAY_MS);
    const recent = contributions.filter((c) => new Date(c.date) >= windowStart && new Date(c.date) <= now);
    if (!achieved && recent.length >= MIN_CONTRIBUTIONS_FOR_ESTIMATE) {
        const first = new Date(recent[0].date);
        const spanDays = (now - first) / DAY_MS;
        if (spanDays >= MIN_SPAN_DAYS_FOR_ESTIMATE) {
            const recentPaise = recent.reduce((a, c) => a + toPaise(c.amount), 0);
            const perDay = recentPaise / spanDays;
            monthlyPace = fromPaise(Math.round(perDay * 30.44));
            if (perDay > 0) estimatedCompletion = new Date(now.getTime() + (remainingPaise / perDay) * DAY_MS);
        }
    }

    let onTrack = null;
    if (achieved) onTrack = true;
    else if (goal.targetDate && estimatedCompletion) onTrack = estimatedCompletion <= new Date(goal.targetDate);

    return {
        saved: fromPaise(savedPaise),
        remaining: fromPaise(remainingPaise),
        percent,
        achieved,
        monthsLeft,
        requiredMonthly,
        monthlyPace,
        estimatedCompletion,
        onTrack,
        contributionCount: contributions.length,
    };
}

const present = (goal, now) => {
    const g = typeof goal.toObject === "function" ? goal.toObject() : goal;
    const contributions = [...g.contributions].sort((a, b) => new Date(b.date) - new Date(a.date));
    return { ...g, contributions, progress: computeGoalProgress(g, now) };
};

export async function listGoals(userId, { includeArchived = false } = {}, now = new Date()) {
    const goals = await Goal.find({ userId, ...(includeArchived ? {} : { status: "active" }) })
        .sort({ status: 1, priority: 1, createdAt: 1 })
        .lean();
    const items = goals.map((g) => present(g, now));
    const totals = items
        .filter((g) => g.status === "active")
        .reduce((a, g) => ({ saved: a.saved + toPaise(g.progress.saved), target: a.target + toPaise(g.targetAmount) }), { saved: 0, target: 0 });
    return { goals: items, summary: { totalSaved: fromPaise(totals.saved), totalTarget: fromPaise(totals.target) } };
}

async function findOwned(userId, id) {
    const goal = await Goal.findOne({ _id: id, userId });
    if (!goal) throw notFound("Goal not found");
    return goal;
}

export async function createGoal(userId, data) {
    return present(await Goal.create({ ...data, userId }));
}

export async function updateGoal(userId, id, data) {
    const goal = await findOwned(userId, id);
    Object.assign(goal, data);
    return present(await goal.save());
}

export async function addContribution(userId, id, contribution) {
    const goal = await findOwned(userId, id);
    goal.contributions.push(contribution);
    return present(await goal.save());
}

export async function removeContribution(userId, id, contributionId) {
    const goal = await findOwned(userId, id);
    const c = goal.contributions.id(contributionId);
    if (!c) throw notFound("Contribution not found");
    c.deleteOne();
    return present(await goal.save());
}

export async function deleteGoal(userId, id) {
    const res = await Goal.deleteOne({ _id: id, userId });
    if (res.deletedCount === 0) throw notFound("Goal not found");
}
