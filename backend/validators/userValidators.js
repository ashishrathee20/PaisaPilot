import { z } from "zod";
import { shortText } from "./common.js";

const email = z
    .string({ error: "Email is required" })
    .trim()
    .min(1, "Email is required")
    .max(254, "Email is too long")
    .pipe(z.email("Invalid email"));

const newPassword = z
    .string({ error: "Password is required" })
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long");

export const registerBody = z.object({
    name: shortText("Name", 80),
    email,
    password: newPassword,
});

export const loginBody = z.object({
    email,
    password: z.string({ error: "Password is required" }).min(1, "Both fields are required.").max(128),
});

export const profileBody = z.object({
    name: shortText("Name", 80),
    email,
});

export const passwordBody = z.object({
    currentPassword: z.string({ error: "Current password is required" }).min(1).max(128),
    newPassword,
});
