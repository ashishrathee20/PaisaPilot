import mongoose from "mongoose";

export const GOAL_STATUSES = ["active", "archived"];

const contributionSchema = new mongoose.Schema(
    {
        amount: { type: Number, required: true, min: 0.01, max: 1e10 },
        date: { type: Date, required: true },
        note: { type: String, trim: true, maxlength: 120, default: "" },
    },
    { _id: true },
);

// A savings goal ("Emergency fund", "New laptop") with the contributions made towards it.
// Saved amount, progress and estimates are always computed from the contributions.
const goalSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
        name: { type: String, required: true, trim: true, maxlength: 80 },
        targetAmount: { type: Number, required: true, min: 1, max: 1e10 },
        targetDate: { type: Date, default: null },
        priority: { type: Number, min: 1, max: 3, default: 2 }, // 1 high, 2 medium, 3 low
        status: { type: String, enum: GOAL_STATUSES, default: "active" },
        contributions: {
            type: [contributionSchema],
            default: [],
            validate: { validator: (a) => a.length <= 2000, message: "Too many contributions on one goal" },
        },
    },
    { timestamps: true },
);

goalSchema.index({ userId: 1, status: 1, priority: 1 });

const goalModel = mongoose.models.goal || mongoose.model("goal", goalSchema);
export default goalModel;
