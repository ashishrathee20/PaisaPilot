import { z } from "zod";
import { amount, date, objectId, shortText } from "./common.js";

const fields = {
    description: shortText("Description", 200),
    amount,
    category: shortText("Category", 50),
    date,
    accountId: objectId.nullable().optional(),
};

// Unknown keys (e.g. id, type, raw sent by the UI) are stripped, never stored.
export const createTransactionBody = z.object(fields);

export const updateTransactionBody = z
    .object(fields)
    .partial()
    .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export const overviewQuery = z.object({
    range: z.enum(["daily", "weekly", "monthly", "yearly"]).default("monthly"),
});
