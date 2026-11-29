import mongoose from "mongoose";

export const FREQUENCIES = ["daily", "weekly", "monthly", "yearly"];
export const RULE_STATUSES = ["active", "paused", "cancelled", "completed"];

// A repeating income or expense (salary, rent, subscriptions, EMIs).
// Entries are generated into the normal income/expense collections when due.
const recurringRuleSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
        type: { type: String, enum: ["income", "expense"], required: true },
        description: { type: String, required: true, trim: true, maxlength: 200 },
        amount: { type: Number, required: true, min: 0.01, max: 1e10 },
        category: { type: String, required: true, trim: true, maxlength: 50 },
        frequency: { type: String, enum: FREQUENCIES, required: true },
        // First occurrence. Its day of month is the anchor for monthly/yearly rules.
        startDate: { type: Date, required: true },
        endDate: { type: Date, default: null },
        // Index (0-based) of the next occurrence to generate, and its date.
        nextIndex: { type: Number, default: 0, min: 0 },
        nextRunDate: { type: Date, required: true },
        status: { type: String, enum: RULE_STATUSES, default: "active" },
        generatedCount: { type: Number, default: 0 },
        lastGeneratedAt: { type: Date, default: null },
    },
    { timestamps: true },
);

recurringRuleSchema.index({ userId: 1, status: 1, nextRunDate: 1 });
recurringRuleSchema.index({ status: 1, nextRunDate: 1 });

const recurringRuleModel =
    mongoose.models.recurringRule || mongoose.model("recurringRule", recurringRuleSchema);
export default recurringRuleModel;
