import { z } from "zod";
import { amount, date, shortText } from "./common.js";
import { FREQUENCIES } from "../models/recurringRuleModel.js";

const endDate = date.nullable().optional();

export const createRuleBody = z
    .object({
        type: z.enum(["income", "expense"]),
        description: shortText("Description", 200),
        amount,
        category: shortText("Category", 50),
        frequency: z.enum(FREQUENCIES),
        startDate: date,
        endDate,
    })
    .refine((v) => !v.endDate || v.endDate >= v.startDate, { message: "End date must be on or after the start date", path: ["endDate"] });

// Type, frequency and start date define the schedule; change them by creating a new rule.
export const updateRuleBody = z
    .object({
        description: shortText("Description", 200).optional(),
        amount: amount.optional(),
        category: shortText("Category", 50).optional(),
        endDate,
    })
    .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export const ruleStatusBody = z.object({ status: z.enum(["active", "paused", "cancelled"]) });
