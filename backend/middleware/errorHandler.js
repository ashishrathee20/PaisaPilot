import mongoose from "mongoose";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

export function notFoundHandler(req, res) {
    res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.path}` });
}

// Central error handler: one consistent response shape, no stack traces or
// internal messages leaked to clients, and every unexpected error is logged.
// Express 5 forwards errors thrown in async handlers here automatically.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
    if (err instanceof AppError) {
        return res.status(err.status).json({
            success: false,
            message: err.message,
            ...(err.details ? { errors: err.details } : {}),
        });
    }

    // Malformed JSON body
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ success: false, message: "Request body is not valid JSON" });
    }
    if (err.type === "entity.too.large") {
        return res.status(413).json({ success: false, message: "Request body is too large" });
    }

    // Invalid ObjectId and similar casting problems
    if (err instanceof mongoose.Error.CastError) {
        return res.status(400).json({ success: false, message: `Invalid ${err.path}` });
    }
    if (err instanceof mongoose.Error.ValidationError) {
        const errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
        return res.status(400).json({ success: false, message: "Validation failed", errors });
    }
    // Duplicate key
    if (err.code === 11000) {
        return res.status(409).json({ success: false, message: "Duplicate record" });
    }

    (req.log ?? logger).error({ err }, "Unhandled error");
    return res.status(500).json({ success: false, message: "Server Error" });
}
