import mongoose from "mongoose";

export const ASSET_TYPES = ["cash", "bank", "investment", "gold", "property", "vehicle", "other"];
export const LIABILITY_TYPES = ["loan", "credit_card", "other"];

// Something you own or owe, with a manually entered value. PaisaPilot doesn't fetch
// bank balances or market prices, so every value is labelled with when it was last updated.
const itemSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
        name: { type: String, required: true, trim: true, maxlength: 80 },
        kind: { type: String, enum: ["asset", "liability"], required: true },
        type: { type: String, required: true },
        value: { type: Number, required: true, min: 0, max: 1e12 },
        // Investments/gold: total amount paid, for gain/loss. Optional.
        costBasis: { type: Number, min: 0, max: 1e12, default: null },
        quantity: { type: Number, min: 0, default: null },
        valuedAt: { type: Date, required: true },
        notes: { type: String, trim: true, maxlength: 200, default: "" },
    },
    { timestamps: true },
);
itemSchema.index({ userId: 1, kind: 1 });

// One row per user per month, updated whenever values change, so history builds up.
const snapshotSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
        month: { type: String, required: true }, // YYYY-MM
        assets: { type: Number, required: true },
        liabilities: { type: Number, required: true },
        net: { type: Number, required: true },
    },
    { timestamps: true },
);
snapshotSchema.index({ userId: 1, month: 1 }, { unique: true });

export const NetWorthItem = mongoose.models.netWorthItem || mongoose.model("netWorthItem", itemSchema);
export const NetWorthSnapshot = mongoose.models.netWorthSnapshot || mongoose.model("netWorthSnapshot", snapshotSchema);
