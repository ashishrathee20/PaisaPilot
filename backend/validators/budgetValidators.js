import { z } from "zod";
import { amount } from "./common.js";
import { BUDGET_PERIODS, BUDGET_STATUSES } from "../models/budgetModel.js";

const thresholds = z
    .array(z.number().int().min(1).max(200))
    .max(6, "At most 6 alert thresholds")
    .transform((arr) => [...new Set(arr)].sort((a, b) => a - b));

// category: a category name, or null / "" for an overall budget.
const category = z
    .string()
    .trim()
    .max(50, "Category is too long")
    .nullable()
    .transform((v) => (v ? v : null));

export const createBudgetBody = z.object({
    name: z.string().trim().max(80).optional(),
    category: category.default(null),
    amount: amount.refine((v) => v >= 1, "Budget must be at least ₹1"),
    period: z.enum(BUDGET_PERIODS).default("monthly"),
    alertThresholds: thresholds.optional(),
});

// Period and category define what a budget measures; changing them would silently
// rewrite its history, so they're fixed. Create a new budget instead.
export const updateBudgetBody = z
    .object({
        name: z.string().trim().max(80).optional(),
        amount: amount.refine((v) => v >= 1, "Budget must be at least ₹1").optional(),
        alertThresholds: thresholds.optional(),
    })
    .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export const budgetStatusBody = z.object({ status: z.enum(BUDGET_STATUSES) });

export const listBudgetsQuery = z.object({
    includeArchived: z
        .enum(["true", "false"])
        .default("false")
        .transform((v) => v === "true"),
});
