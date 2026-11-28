import mongoose from "mongoose";

export const BUDGET_PERIODS = ["weekly", "monthly"];
export const BUDGET_STATUSES = ["active", "paused"];
export const DEFAULT_THRESHOLDS = [50, 75, 90, 100];

// A spending limit for one expense category (or for all expenses when category is null)
// over a repeating period. Spending is never stored here: it is always computed from
// real expense records, so a budget can't drift out of sync with the transactions.
const budgetSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
        name: { type: String, trim: true, maxlength: 80 },
        // null = overall budget across every expense category
        category: { type: String, trim: true, maxlength: 50, default: null },
        // Limit in rupees, at most 2 decimal places (validated before saving).
        amount: { type: Number, required: true, min: 1, max: 1e10 },
        period: { type: String, enum: BUDGET_PERIODS, default: "monthly" },
        alertThresholds: {
            type: [Number],
            default: () => [...DEFAULT_THRESHOLDS],
            validate: {
                validator: (arr) => arr.length <= 6 && arr.every((n) => Number.isInteger(n) && n >= 1 && n <= 200),
                message: "Alert thresholds must be up to 6 whole percentages between 1 and 200",
            },
        },
        status: { type: String, enum: BUDGET_STATUSES, default: "active" },
        archived: { type: Boolean, default: false },
        archivedAt: { type: Date, default: null },
    },
    { timestamps: true },
);

// One live budget per (user, period, category). Archived budgets are kept for history
// and excluded from the uniqueness rule. The index also prevents duplicates from
// concurrent create requests, which an application-level check alone cannot.
budgetSchema.index(
    { userId: 1, period: 1, category: 1 },
    { unique: true, partialFilterExpression: { archived: false } },
);

const budgetModel = mongoose.models.budget || mongoose.model("budget", budgetSchema);
export default budgetModel;
