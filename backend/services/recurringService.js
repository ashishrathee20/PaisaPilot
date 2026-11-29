import Rule from "../models/recurringRuleModel.js";
import Income from "../models/incomeModel.js";
import Expense from "../models/expenseModel.js";
import { conflict, notFound } from "../lib/errors.js";
import { logger } from "../lib/logger.js";
import { fromPaise, toPaise } from "../utils/money.js";

// Safety cap: never generate more than this many entries for one rule in one run
// (e.g. a daily rule started years in the past).
const MAX_PER_RUN = 400;

const modelFor = (type) => (type === "income" ? Income : Expense);
const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * Date of the k-th occurrence (0-based), computed from the start date each time so
 * there is no drift. Monthly/yearly rules keep the start's day of month and clamp it to
 * short months (31 Jan -> 28/29 Feb -> 31 Mar). Times are fixed at local noon so a
 * timezone shift can never move an occurrence to a different day.
 */
export function occurrenceAt(startDate, frequency, k) {
    const s = new Date(startDate);
    const y = s.getFullYear();
    const m = s.getMonth();
    const d = s.getDate();
    switch (frequency) {
        case "daily":
            return new Date(y, m, d + k, 12);
        case "weekly":
            return new Date(y, m, d + 7 * k, 12);
        case "monthly": {
            const total = m + k;
            const ty = y + Math.floor(total / 12);
            const tm = ((total % 12) + 12) % 12;
            const daysInMonth = new Date(ty, tm + 1, 0).getDate();
            return new Date(ty, tm, Math.min(d, daysInMonth), 12);
        }
        case "yearly": {
            const ty = y + k;
            const daysInMonth = new Date(ty, m + 1, 0).getDate();
            return new Date(ty, m, Math.min(d, daysInMonth), 12);
        }
        default:
            throw new Error(`Unknown frequency ${frequency}`);
    }
}

/** Monthly-equivalent amount in paise, for "what do my commitments cost per month". */
export function monthlyEquivalentPaise(amount, frequency) {
    const p = toPaise(amount);
    switch (frequency) {
        case "daily":
            return Math.round((p * 365) / 12);
        case "weekly":
            return Math.round((p * 52) / 12);
        case "monthly":
            return p;
        case "yearly":
            return Math.round(p / 12);
        default:
            return 0;
    }
}

const isPastEnd = (rule, date) => rule.endDate && date > endOfDay(new Date(rule.endDate));

/**
 * Generates every due occurrence of one rule up to today.
 * Safe to call any number of times, concurrently: the unique (ruleId, occurrenceDate)
 * index rejects duplicates, and the rule's position only advances with a
 * compare-and-set on nextIndex.
 */
async function generateForRule(rule, now) {
    const limit = endOfDay(now);
    const docs = [];
    let k = rule.nextIndex;
    let date = occurrenceAt(rule.startDate, rule.frequency, k);

    while (date <= limit && !isPastEnd(rule, date) && docs.length < MAX_PER_RUN) {
        docs.push({
            userId: rule.userId,
            description: rule.description,
            amount: rule.amount,
            category: rule.category,
            date,
            type: rule.type,
            recurringRuleId: rule._id,
            occurrenceDate: date,
        });
        k += 1;
        date = occurrenceAt(rule.startDate, rule.frequency, k);
    }
    if (docs.length === 0 && !isPastEnd(rule, date)) return 0;

    let inserted = 0;
    if (docs.length) {
        try {
            const res = await modelFor(rule.type).insertMany(docs, { ordered: false });
            inserted = res.length;
        } catch (err) {
            // Duplicates mean another run already created those entries: expected, not an error.
            const writeErrors = err.writeErrors ?? [];
            if (!writeErrors.length || writeErrors.some((e) => (e.code ?? e.err?.code) !== 11000)) throw err;
            inserted = err.insertedDocs?.length ?? docs.length - writeErrors.length;
        }
    }

    const finished = isPastEnd(rule, date);
    await Rule.updateOne(
        { _id: rule._id, nextIndex: rule.nextIndex }, // compare-and-set
        {
            $set: {
                nextIndex: k,
                nextRunDate: date,
                lastGeneratedAt: docs.length ? new Date() : rule.lastGeneratedAt,
                ...(finished ? { status: "completed" } : {}),
            },
            $inc: { generatedCount: inserted },
        },
    );
    return inserted;
}

/** Generate all due entries for one user (called before reads) or for everyone (scheduler). */
export async function processDueRules({ userId, now = new Date() } = {}) {
    const filter = { status: "active", nextRunDate: { $lte: endOfDay(now) }, ...(userId ? { userId } : {}) };
    const rules = await Rule.find(filter).lean();
    let total = 0;
    for (const rule of rules) total += await generateForRule(rule, now);
    return total;
}

/** Hourly background generation, so entries appear even if the user doesn't open the app. */
export function startRecurringScheduler(intervalMs = 60 * 60 * 1000) {
    const run = () =>
        processDueRules()
            .then((n) => n && logger.info({ generated: n }, "Recurring entries generated"))
            .catch((err) => logger.error({ err: err.message }, "Recurring scheduler failed"));
    run();
    return setInterval(run, intervalMs).unref();
}

// ------------------------------------------------------------------ CRUD

const present = (rule, now = new Date()) => {
    const upcoming = [];
    if (rule.status === "active" || rule.status === "paused") {
        for (let k = rule.nextIndex; upcoming.length < 3 && k < rule.nextIndex + 50; k++) {
            const d = occurrenceAt(rule.startDate, rule.frequency, k);
            if (isPastEnd(rule, d)) break;
            if (d >= startOfDay(now)) upcoming.push(d);
        }
    }
    const monthly = monthlyEquivalentPaise(rule.amount, rule.frequency);
    return { ...rule, upcoming, monthlyEquivalent: fromPaise(monthly), yearlyEquivalent: fromPaise(monthly * 12) };
};

export async function listRules(userId, now = new Date()) {
    await processDueRules({ userId, now });
    const rules = await Rule.find({ userId, status: { $ne: "cancelled" } })
        .sort({ status: 1, nextRunDate: 1 })
        .lean();
    const items = rules.map((r) => present(r, now));
    const active = items.filter((r) => r.status === "active");
    const sum = (type) => fromPaise(active.filter((r) => r.type === type).reduce((a, r) => a + toPaise(r.monthlyEquivalent), 0));
    return {
        rules: items,
        summary: { monthlyExpenses: sum("expense"), monthlyIncome: sum("income"), activeCount: active.length },
    };
}

export async function createRule(userId, data, now = new Date()) {
    const rule = await Rule.create({
        ...data,
        userId,
        nextIndex: 0,
        nextRunDate: occurrenceAt(data.startDate, data.frequency, 0),
    });
    await processDueRules({ userId, now }); // backfill anything already due (e.g. start date in the past)
    return present((await Rule.findById(rule._id).lean()) ?? rule.toObject(), now);
}

async function findOwned(userId, id) {
    const rule = await Rule.findOne({ _id: id, userId, status: { $ne: "cancelled" } });
    if (!rule) throw notFound("Recurring rule not found");
    return rule;
}

// Amount/description/category/end date can change; future entries use the new values,
// past entries are left as recorded.
export async function updateRule(userId, id, data) {
    const rule = await findOwned(userId, id);
    if (rule.status === "completed" && !("endDate" in data)) throw conflict("This rule has finished; extend its end date to change it.");
    Object.assign(rule, data);
    if ("endDate" in data && rule.status === "completed" && !isPastEnd(rule, rule.nextRunDate)) rule.status = "active";
    await rule.save();
    return present(rule.toObject());
}

/** Pause, resume or cancel. Resuming skips the paused period instead of backfilling it. */
export async function setRuleStatus(userId, id, status, now = new Date()) {
    const rule = await findOwned(userId, id);
    if (status === "active" && rule.status === "paused") {
        let k = rule.nextIndex;
        while (occurrenceAt(rule.startDate, rule.frequency, k) < startOfDay(now) && k < rule.nextIndex + 100000) k++;
        rule.nextIndex = k;
        rule.nextRunDate = occurrenceAt(rule.startDate, rule.frequency, k);
    }
    rule.status = status;
    await rule.save();
    return present(rule.toObject(), now);
}
