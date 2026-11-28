import mongoose from "mongoose";
import { logger } from "../lib/logger.js";

// The connection URI comes from MONGO_URI in backend/.env (validated in config/env.js).
// Never paste the URI directly into this file. See backend/README.md for setup steps.

mongoose.connection.on("connected", () => logger.info("DB connected"));
mongoose.connection.on("disconnected", () => logger.warn("DB disconnected"));
mongoose.connection.on("reconnected", () => logger.info("DB reconnected"));
mongoose.connection.on("error", (err) => logger.error({ err: err.message }, "DB error"));

export const connectDB = async (uri, { retries = 5, delayMs = 3000 } = {}) => {
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
            return mongoose.connection;
        } catch (err) {
            logger.error(`DB connection attempt ${attempt}/${retries} failed: ${err.message}`);
            if (attempt === retries) throw err;
            await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
    }
};
