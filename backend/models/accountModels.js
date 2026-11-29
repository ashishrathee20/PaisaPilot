import mongoose from "mongoose";

export const ACCOUNT_TYPES = ["bank", "cash", "credit_card", "wallet", "other"];

// Where money sits: a bank account, cash in hand, a card, a UPI wallet.
// Each user has exactly one default account; transactions without an accountId belong to it,
// so existing data needs no migration.
const accountSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
        name: { type: String, required: true, trim: true, maxlength: 60 },
        type: { type: String, enum: ACCOUNT_TYPES, default: "bank" },
        // Balance before the first transaction recorded here (negative allowed, e.g. card dues).
        openingBalance: { type: Number, default: 0, min: -1e12, max: 1e12 },
        isDefault: { type: Boolean, default: false },
        archived: { type: Boolean, default: false },
    },
    { timestamps: true },
);
accountSchema.index({ userId: 1, archived: 1 });
// At most one default account per user, enforced by the database.
accountSchema.index({ userId: 1, isDefault: 1 }, { unique: true, partialFilterExpression: { isDefault: true } });

// Moving money between two of the user's accounts. One document, so it's atomic by
// construction (no multi-document transaction needed), and it's never income or spending.
const transferSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
        fromAccountId: { type: mongoose.Schema.Types.ObjectId, ref: "account", required: true },
        toAccountId: { type: mongoose.Schema.Types.ObjectId, ref: "account", required: true },
        amount: { type: Number, required: true, min: 0.01, max: 1e12 },
        date: { type: Date, required: true },
        note: { type: String, trim: true, maxlength: 120, default: "" },
    },
    { timestamps: true },
);
transferSchema.index({ userId: 1, date: -1 });

export const Account = mongoose.models.account || mongoose.model("account", accountSchema);
export const Transfer = mongoose.models.transfer || mongoose.model("transfer", transferSchema);
