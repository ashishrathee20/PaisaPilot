import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";

const handler = (req, res, next, options) =>
    res.status(options.statusCode).json({ success: false, message: options.message });

const make = (windowMs, limit, message) =>
    rateLimit({
        windowMs,
        limit,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message,
        handler,
        // Limits are disabled in tests so suites aren't flaky; covered by config, not behaviour.
        skip: () => env.isTest,
    });

// Brute-force protection for login / registration.
export const authLimiter = make(15 * 60 * 1000, 20, "Too many attempts. Please try again in 15 minutes.");

// AI requests cost money; cap them per client.
export const aiLimiter = make(60 * 60 * 1000, 30, "AI Help limit reached. Please try again later.");

// File uploads (CSV import) are heavier than normal requests.
export const uploadLimiter = make(60 * 60 * 1000, 40, "Too many uploads. Please try again later.");

// General API ceiling.
export const apiLimiter = make(60 * 1000, 300, "Too many requests. Please slow down.");
