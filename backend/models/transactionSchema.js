import mongoose from "mongoose";

// Shared schema for the income and expense collections (they have identical shape).
// Collection names and existing fields are unchanged, so existing data keeps working.
export function buildTransactionSchema(type) {
    const schema = new mongoose.Schema(
        {
            description: { type: String, required: true, trim: true, maxlength: 200 },
            // Rupees, at most 2 decimal places (validated and rounded before saving).
            amount: { type: Number, required: true, min: 0.01, max: 1e10 },
            category: { type: String, required: true, trim: true, maxlength: 50 },
            date: { type: Date, required: true },
            userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
            type: { type: String, default: type },
            // Set only on entries generated from a recurring rule.
            recurringRuleId: { type: mongoose.Schema.Types.ObjectId, ref: "recurringRule" },
            occurrenceDate: { type: Date },
            // Set only on CSV-imported entries: hash of (type, date, amount, description, ordinal).
            importFingerprint: { type: String },
            // Optional; transactions without one belong to the user's default account.
            accountId: { type: mongoose.Schema.Types.ObjectId, ref: "account" },
        },
        { timestamps: true },
    );

    // Every query is scoped by userId and usually sorted / filtered by date.
    schema.index({ userId: 1, date: -1 });
    schema.index({ userId: 1, category: 1, date: -1 });
    // Idempotency for recurring rules: one entry per (rule, occurrence), even if
    // generation runs twice concurrently or is retried after a crash.
    schema.index(
        { recurringRuleId: 1, occurrenceDate: 1 },
        { unique: true, partialFilterExpression: { recurringRuleId: { $exists: true } } },
    );
    // Importing the same statement twice can't create duplicates.
    schema.index(
        { userId: 1, importFingerprint: 1 },
        { unique: true, partialFilterExpression: { importFingerprint: { $exists: true } } },
    );

    return schema;
}
