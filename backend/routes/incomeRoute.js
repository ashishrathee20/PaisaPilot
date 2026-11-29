import express from "express";
import authMiddleware from "../middleware/auth.js";
import materializeRecurring from "../middleware/materializeRecurring.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../validators/common.js";
import { createTransactionBody, overviewQuery, updateTransactionBody } from "../validators/transactionValidators.js";
import {
    addIncome,
    deleteIncome,
    downloadIncomeExcel,
    getAllIncome,
    getIncomeOverview,
    updateIncome,
} from "../controllers/incomeController.js";

const incomeRouter = express.Router();
incomeRouter.use(authMiddleware, materializeRecurring);

incomeRouter.post("/add", validate({ body: createTransactionBody }), addIncome);
incomeRouter.get("/get", getAllIncome);
incomeRouter.put("/update/:id", validate({ params: idParams, body: updateTransactionBody }), updateIncome);
incomeRouter.get("/downloadexcel", downloadIncomeExcel);
incomeRouter.delete("/delete/:id", validate({ params: idParams }), deleteIncome);
incomeRouter.get("/overview", validate({ query: overviewQuery }), getIncomeOverview);

export default incomeRouter;
