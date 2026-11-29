import mongoose from "mongoose";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { connectDB } from "./config/db.js";
import { createApp } from "./app.js";
import { startRecurringScheduler } from "./services/recurringService.js";

const app = createApp();

// Connect to the database first, then start accepting requests.
try {
    await connectDB(env.MONGO_URI);
} catch (err) {
    logger.fatal({ err: err.message }, "Could not connect to the database");
    process.exit(1);
}

const server = app.listen(env.PORT, () => {
    logger.info(`Server started on http://localhost:${env.PORT}`);
});

// Generate due recurring income/expenses every hour (also done on demand before reads).
const scheduler = startRecurringScheduler();

// Graceful shutdown: stop accepting connections, finish in-flight requests, close the DB.
const shutdown = (signal) => {
    logger.info(`${signal} received, shutting down`);
    clearInterval(scheduler);
    server.close(async () => {
        await mongoose.connection.close();
        process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
