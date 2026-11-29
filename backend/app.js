import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import mongoose from "mongoose";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { apiLimiter } from "./middleware/rateLimiters.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

import userRouter from "./routes/userRoute.js";
import incomeRouter from "./routes/incomeRoute.js";
import expenseRouter from "./routes/expenseRoute.js";
import dashboardRouter from "./routes/dashboardRoute.js";
import aiRouter from "./routes/aiRoute.js";
import budgetRouter from "./routes/budgetRoute.js";
import recurringRouter from "./routes/recurringRoute.js";
import goalRouter from "./routes/goalRoute.js";
import importRouter from "./routes/importRoute.js";
import reportRouter from "./routes/reportRoute.js";
import analyticsRouter from "./routes/analyticsRoute.js";
import receiptRouter from "./routes/receiptRoute.js";
import netWorthRouter from "./routes/netWorthRoute.js";
import accountRouter from "./routes/accountRoute.js";

// Builds the Express app without connecting to the database or listening,
// so tests can exercise it with supertest against an in-memory MongoDB.
export function createApp() {
    const app = express();

    app.disable("x-powered-by");
    // Behind a reverse proxy (Render, Railway, Nginx) this makes req.ip and rate limits correct.
    if (env.isProduction) app.set("trust proxy", 1);

    app.use(helmet());
    app.use(
        cors({
            origin(origin, callback) {
                // Requests without an Origin header (curl, server-to-server, health checks) are allowed.
                if (!origin || env.corsOrigins.includes(origin)) return callback(null, true);
                return callback(null, false);
            },
        }),
    );
    app.use(compression());
    app.use(express.json({ limit: "100kb" }));
    app.use(express.urlencoded({ extended: true, limit: "100kb" }));
    app.use(
        pinoHttp({
            logger,
            autoLogging: { ignore: (req) => req.url.startsWith("/api/health") },
            customLogLevel: (req, res, err) => (err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"),
        }),
    );

    // Health checks: liveness (process is up) and readiness (database reachable).
    app.get("/api/health", (req, res) => res.json({ status: "ok", uptime: Math.round(process.uptime()) }));
    app.get("/api/ready", (req, res) => {
        const ready = mongoose.connection.readyState === 1;
        res.status(ready ? 200 : 503).json({ status: ready ? "ready" : "not_ready", database: ready ? "connected" : "disconnected" });
    });

    app.use("/api", apiLimiter);
    app.use("/api/user", userRouter);
    app.use("/api/income", incomeRouter);
    app.use("/api/expense", expenseRouter);
    app.use("/api/dashboard", dashboardRouter);
    app.use("/api/ai", aiRouter);
    app.use("/api/budgets", budgetRouter);
    app.use("/api/recurring", recurringRouter);
    app.use("/api/goals", goalRouter);
    app.use("/api/import", importRouter);
    app.use("/api/reports", reportRouter);
    app.use("/api/analytics", analyticsRouter);
    app.use("/api/receipts", receiptRouter);
    app.use("/api/networth", netWorthRouter);
    app.use("/api/accounts", accountRouter);

    app.get("/", (req, res) => res.send("API WORKING"));

    app.use(notFoundHandler);
    app.use(errorHandler);
    return app;
}
