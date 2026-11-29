import XLSX from "xlsx";
import getDateRange from "../utils/dateFilter.js";
import { averageRupees, sumRupees } from "../utils/money.js";
import { notFound } from "../lib/errors.js";
import { assertOwnedAccount } from "./accountService.js";

// Business logic shared by income and expenses.
// Every query includes userId, so a user can only ever read or change their own records.
export function createTransactionService(Model) {
    return {
        async create(userId, data) {
            await assertOwnedAccount(userId, data.accountId); // can't tag another user's account
            return Model.create({ ...data, userId });
        },

        list(userId) {
            return Model.find({ userId }).sort({ date: -1 }).lean();
        },

        async update(userId, id, data) {
            await assertOwnedAccount(userId, data.accountId);
            const doc = await Model.findOneAndUpdate({ _id: id, userId }, data, {
                returnDocument: "after",
                runValidators: true,
            });
            if (!doc) throw notFound(`${Model.modelName === "income" ? "Income" : "Expense"} not found`);
            return doc;
        },

        async remove(userId, id) {
            const doc = await Model.findOneAndDelete({ _id: id, userId });
            if (!doc) throw notFound(`${Model.modelName === "income" ? "Income" : "Expense"} not found`);
            return doc;
        },

        async overview(userId, range, recentLimit) {
            const { start, end } = getDateRange(range);
            const items = await Model.find({ userId, date: { $gte: start, $lte: end } })
                .sort({ date: -1 })
                .lean();
            return {
                total: sumRupees(items),
                average: averageRupees(items),
                count: items.length,
                recent: items.slice(0, recentLimit),
            };
        },

        // Builds the spreadsheet in memory. Nothing is written to the server's disk,
        // so concurrent downloads can never serve one user's file to another user.
        async exportXlsx(userId, sheetName) {
            const items = await this.list(userId);
            const rows = items.map((t) => ({
                Description: t.description,
                Amount: t.amount,
                Category: t.category,
                Date: new Date(t.date).toISOString().slice(0, 10),
            }));
            const sheet = XLSX.utils.json_to_sheet(rows, { header: ["Description", "Amount", "Category", "Date"] });
            const book = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(book, sheet, sheetName);
            return XLSX.write(book, { type: "buffer", bookType: "xlsx" });
        },
    };
}
