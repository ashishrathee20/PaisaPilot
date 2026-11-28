import mongoose from "mongoose";
import { buildTransactionSchema } from "./transactionSchema.js";

const expenseModel = mongoose.models.expense || mongoose.model("expense", buildTransactionSchema("expense"));
export default expenseModel;
