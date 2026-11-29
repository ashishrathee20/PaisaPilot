import { z } from "zod";
import { amount, date, objectId, shortText } from "./common.js";
import { GOAL_STATUSES } from "../models/goalModel.js";

const target = amount.refine((v) => v >= 1, "Target must be at least ₹1");

export const createGoalBody = z.object({
    name: shortText("Name", 80),
    targetAmount: target,
    targetDate: date.nullable().optional(),
    priority: z.coerce.number().int().min(1).max(3).optional(),
});

export const updateGoalBody = z
    .object({
        name: shortText("Name", 80).optional(),
        targetAmount: target.optional(),
        targetDate: date.nullable().optional(),
        priority: z.coerce.number().int().min(1).max(3).optional(),
        status: z.enum(GOAL_STATUSES).optional(),
    })
    .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export const contributionBody = z.object({
    amount,
    date: date.refine((d) => d <= new Date(Date.now() + 24 * 60 * 60 * 1000), "Contribution date can't be in the future"),
    note: z.string().trim().max(120).optional(),
});

export const contributionParams = z.object({ id: objectId, contributionId: objectId });

export const listGoalsQuery = z.object({
    includeArchived: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
});
