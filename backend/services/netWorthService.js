import { ASSET_TYPES, LIABILITY_TYPES, NetWorthItem, NetWorthSnapshot } from "../models/netWorthModels.js";
import { badRequest, notFound } from "../lib/errors.js";
import { fromPaise, toPaise } from "../utils/money.js";

const STALE_DAYS = 90;
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Pure summary (exported for tests). All money in integer paise. */
export function summarizeNetWorth(items, now = new Date()) {
    let assets = 0;
    let liabilities = 0;
    const byType = new Map();
    let invested = 0;
    let investedValue = 0;

    const enriched = items.map((it) => {
        const v = toPaise(it.value);
        if (it.kind === "asset") {
            assets += v;
            byType.set(it.type, (byType.get(it.type) ?? 0) + v);
        } else {
            liabilities += v;
        }
        let gain = null;
        let gainPercent = null;
        if (it.kind === "asset" && it.costBasis !== null && it.costBasis !== undefined && it.costBasis > 0) {
            const cost = toPaise(it.costBasis);
            invested += cost;
            investedValue += v;
            gain = fromPaise(v - cost);
            gainPercent = Math.round(((v - cost) / cost) * 1000) / 10;
        }
        const ageDays = Math.floor((now - new Date(it.valuedAt)) / (24 * 60 * 60 * 1000));
        return { ...it, gain, gainPercent, stale: ageDays > STALE_DAYS, ageDays };
    });

    return {
        items: enriched,
        totals: { assets: fromPaise(assets), liabilities: fromPaise(liabilities), net: fromPaise(assets - liabilities) },
        allocation: [...byType.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([type, p]) => ({ type, value: fromPaise(p), percent: assets ? Math.round((p / assets) * 1000) / 10 : 0 })),
        investments: invested
            ? { invested: fromPaise(invested), currentValue: fromPaise(investedValue), gain: fromPaise(investedValue - invested), gainPercent: Math.round(((investedValue - invested) / invested) * 1000) / 10 }
            : null,
    };
}

async function recordSnapshot(userId, totals, now = new Date()) {
    await NetWorthSnapshot.updateOne(
        { userId, month: monthKey(now) },
        { $set: { assets: totals.assets, liabilities: totals.liabilities, net: totals.net } },
        { upsert: true },
    );
}

export async function getNetWorth(userId, now = new Date()) {
    const items = await NetWorthItem.find({ userId }).sort({ kind: 1, value: -1 }).lean();
    const summary = summarizeNetWorth(items, now);
    if (items.length) await recordSnapshot(userId, summary.totals, now);
    const history = await NetWorthSnapshot.find({ userId }).sort({ month: -1 }).limit(24).lean();
    return { ...summary, history: history.reverse().map(({ month, assets, liabilities, net }) => ({ month, assets, liabilities, net })) };
}

async function refreshSnapshot(userId) {
    const items = await NetWorthItem.find({ userId }).lean();
    await recordSnapshot(userId, summarizeNetWorth(items).totals);
}

export async function createItem(userId, data) {
    const item = await NetWorthItem.create({ ...data, userId, valuedAt: data.valuedAt ?? new Date() });
    await refreshSnapshot(userId);
    return item;
}

export async function updateItem(userId, id, data) {
    const item = await NetWorthItem.findOne({ _id: id, userId });
    if (!item) throw notFound("Item not found");
    if (data.type && !(item.kind === "asset" ? ASSET_TYPES : LIABILITY_TYPES).includes(data.type)) {
        throw badRequest(`"${data.type}" isn't a valid type for this ${item.kind}`);
    }
    if (item.kind === "liability" && data.costBasis != null) throw badRequest("Cost basis applies to assets only");
    Object.assign(item, data);
    // A new value means a new valuation date, unless the user gave one.
    if ("value" in data && !("valuedAt" in data)) item.valuedAt = new Date();
    await item.save();
    await refreshSnapshot(userId);
    return item;
}

export async function deleteItem(userId, id) {
    const res = await NetWorthItem.deleteOne({ _id: id, userId });
    if (!res.deletedCount) throw notFound("Item not found");
    await refreshSnapshot(userId);
}
