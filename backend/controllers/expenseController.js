import expenseModel from "../models/expenseModel.js";
import { createTransactionController } from "./transactionController.js";

const c = createTransactionController(expenseModel, {
    label: "Expense",
    totalKey: "totalExpense",
    averageKey: "averageExpense",
    recentLimit: 5,
    fileName: "expense_details.xlsx",
});

export const addExpense = c.add;
export const getAllExpense = c.getAll;
export const updateExpense = c.update;
export const deleteExpense = c.remove;
export const getExpenseOverview = c.overview;
export const downloadExpenseExcel = c.download;
