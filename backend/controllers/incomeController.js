import incomeModel from "../models/incomeModel.js";
import { createTransactionController } from "./transactionController.js";

const c = createTransactionController(incomeModel, {
    label: "Income",
    totalKey: "totalIncome",
    averageKey: "averageIncome",
    recentLimit: 9,
    fileName: "income_details.xlsx",
});

export const addIncome = c.add;
export const getAllIncome = c.getAll;
export const updateIncome = c.update;
export const deleteIncome = c.remove;
export const getIncomeOverview = c.overview;
export const downloadIncomeExcel = c.download;
