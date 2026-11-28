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
        },
        { timestamps: true },
    );

    // Every query is scoped by userId and usually sorted / filtered by date.
    schema.index({ userId: 1, date: -1 });
    schema.index({ userId: 1, category: 1, date: -1 });

    return schema;
}
