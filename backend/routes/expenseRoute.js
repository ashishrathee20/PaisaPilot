import express from "express";
import authMiddleware from "../middleware/auth.js";
import materializeRecurring from "../middleware/materializeRecurring.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../validators/common.js";
import { createTransactionBody, overviewQuery, updateTransactionBody } from "../validators/transactionValidators.js";
import {
    addExpense,
    deleteExpense,
    downloadExpenseExcel,
    getAllExpense,
    getExpenseOverview,
    updateExpense,
} from "../controllers/expenseController.js";

const expenseRouter = express.Router();
expenseRouter.use(authMiddleware, materializeRecurring);

expenseRouter.post("/add", validate({ body: createTransactionBody }), addExpense);
expenseRouter.get("/get", getAllExpense);
expenseRouter.put("/update/:id", validate({ params: idParams, body: updateTransactionBody }), updateExpense);
expenseRouter.get("/downloadexcel", downloadExpenseExcel);
expenseRouter.delete("/delete/:id", validate({ params: idParams }), deleteExpense);
expenseRouter.get("/overview", validate({ query: overviewQuery }), getExpenseOverview);

export default expenseRouter;
