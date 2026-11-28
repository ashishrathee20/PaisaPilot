import mongoose from "mongoose";
import { z } from "zod";
import { roundRupees } from "../utils/money.js";

export const objectId = z
    .string()
    .refine((v) => mongoose.isValidObjectId(v), "Invalid id");

export const idParams = z.object({ id: objectId });

// A positive rupee amount, rounded to whole paise.
export const amount = z.coerce
    .number({ error: "Amount must be a number" })
    .refine(Number.isFinite, "Amount must be a number")
    .positive("Amount must be greater than 0")
    .max(1e10, "Amount is too large")
    .transform(roundRupees)
    .refine((v) => v >= 0.01, "Amount must be at least ₹0.01");

export const date = z.coerce
    .date({ error: "Invalid date" })
    .refine((d) => d.getFullYear() >= 1970 && d.getFullYear() <= 2100, "Date is out of range");

export const shortText = (label, max) =>
    z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `${label} is too long`);
