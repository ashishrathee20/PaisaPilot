import pino from "pino";
import { env } from "../config/env.js";

// Structured JSON logs in production, readable logs in development, silent in tests.
// Secrets and personal data are redacted so they never reach log storage.
export const logger = pino({
    level: env.LOG_LEVEL ?? (env.isTest ? "silent" : env.isProduction ? "info" : "debug"),
    redact: {
        paths: [
            "req.headers.authorization",
            "req.headers.cookie",
            "*.password",
            "*.currentPassword",
            "*.newPassword",
            "*.token",
        ],
        censor: "[REDACTED]",
    },
    ...(env.isProduction || env.isTest
        ? {}
        : { transport: { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } } }),
});
