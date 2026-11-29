import { Account, Transfer } from "../models/accountModels.js";
import Income from "../models/incomeModel.js";
import Expense from "../models/expenseModel.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import { fromPaise, toPaise } from "../utils/money.js";

const paiseExpr = { $round: [{ $multiply: ["$amount", 100] }, 0] };

/** Returns the user's default account, creating "Main account" the first time. Race-safe. */
export async function ensureDefaultAccount(userId) {
    const existing = await Account.findOne({ userId, isDefault: true });
    if (existing) return existing;
    try {
        return await Account.create({ userId, name: "Main account", type: "bank", isDefault: true });
    } catch (err) {
        if (err.code === 11000) return Account.findOne({ userId, isDefault: true }); // created concurrently
        throw err;
    }
}

/** Throws unless accountId is one of this user's active accounts. Used before tagging transactions. */
export async function assertOwnedAccount(userId, accountId) {
    if (!accountId) return;
    const ok = await Account.exists({ _id: accountId, userId, archived: false });
    if (!ok) throw badRequest("Choose one of your accounts.");
}

const groupByAccount = (Model, userId) =>
    Model.aggregate([{ $match: { userId } }, { $group: { _id: "$accountId", paise: { $sum: paiseExpr } } }]);

/**
 * Balance of each account = opening balance + income - expenses + transfers in - transfers out.
 * Transactions without an accountId count towards the default account.
 */
export async function listAccounts(userId, { includeArchived = false } = {}) {
    const def = await ensureDefaultAccount(userId);
    const [accounts, inc, exp, tIn, tOut] = await Promise.all([
        Account.find({ userId, ...(includeArchived ? {} : { archived: false }) }).sort({ isDefault: -1, createdAt: 1 }).lean(),
        groupByAccount(Income, userId),
        groupByAccount(Expense, userId),
        Transfer.aggregate([{ $match: { userId } }, { $group: { _id: "$toAccountId", paise: { $sum: paiseExpr } } }]),
        Transfer.aggregate([{ $match: { userId } }, { $group: { _id: "$fromAccountId", paise: { $sum: paiseExpr } } }]),
    ]);

    const key = (id) => (id ? String(id) : String(def._id)); // null accountId -> default account
    const add = (map, rows) => rows.forEach((r) => map.set(key(r._id), (map.get(key(r._id)) ?? 0) + r.paise));
    const incomeBy = new Map();
    const expenseBy = new Map();
    const inBy = new Map();
    const outBy = new Map();
    add(incomeBy, inc);
    add(expenseBy, exp);
    add(inBy, tIn);
    add(outBy, tOut);

    let total = 0;
    const items = accounts.map((a) => {
        const id = String(a._id);
        const p = toPaise(a.openingBalance) + (incomeBy.get(id) ?? 0) - (expenseBy.get(id) ?? 0) + (inBy.get(id) ?? 0) - (outBy.get(id) ?? 0);
        if (!a.archived) total += p;
        return {
            ...a,
            balance: fromPaise(p),
            income: fromPaise(incomeBy.get(id) ?? 0),
            expenses: fromPaise(expenseBy.get(id) ?? 0),
            transfersIn: fromPaise(inBy.get(id) ?? 0),
            transfersOut: fromPaise(outBy.get(id) ?? 0),
        };
    });
    return { accounts: items, total: fromPaise(total) };
}

export async function createAccount(userId, data) {
    await ensureDefaultAccount(userId);
    return Account.create({ ...data, userId, isDefault: false });
}

async function findOwned(userId, id) {
    const acc = await Account.findOne({ _id: id, userId });
    if (!acc) throw notFound("Account not found");
    return acc;
}

export async function updateAccount(userId, id, data) {
    const acc = await findOwned(userId, id);
    Object.assign(acc, data);
    return acc.save();
}

export async function setDefault(userId, id) {
    const acc = await findOwned(userId, id);
    if (acc.archived) throw badRequest("Unarchive the account first.");
    if (acc.isDefault) return acc;
    await Account.updateMany({ userId, isDefault: true }, { $set: { isDefault: false } });
    acc.isDefault = true;
    return acc.save();
}

// Archived accounts keep their history and balance; they're hidden from pickers.
export async function archiveAccount(userId, id) {
    const acc = await findOwned(userId, id);
    if (acc.isDefault) throw conflict("Make another account the default before archiving this one.");
    acc.archived = true;
    return acc.save();
}

// ------------------------------------------------------------------ transfers

export async function listTransfers(userId, limit = 50) {
    return Transfer.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(limit).lean();
}

export async function createTransfer(userId, { fromAccountId, toAccountId, amount, date, note }) {
    if (String(fromAccountId) === String(toAccountId)) throw badRequest("Choose two different accounts.");
    const count = await Account.countDocuments({ userId, archived: false, _id: { $in: [fromAccountId, toAccountId] } });
    if (count !== 2) throw badRequest("Both accounts must be yours and active.");
    return Transfer.create({ userId, fromAccountId, toAccountId, amount, date, note });
}

export async function deleteTransfer(userId, id) {
    const res = await Transfer.deleteOne({ _id: id, userId });
    if (!res.deletedCount) throw notFound("Transfer not found");
}
