import mongoose from "mongoose";
import { buildTransactionSchema } from "./transactionSchema.js";

const incomeModel = mongoose.models.income || mongoose.model("income", buildTransactionSchema("income"));
export default incomeModel;
