import { afterAll, beforeAll, beforeEach, inject } from "vitest";
import mongoose from "mongoose";

// Environment must be set before any app module (config/env.js) is imported.
process.env.NODE_ENV = "test";
process.env.MONGO_URI = inject("mongoUri");
process.env.JWT_SECRET = "test-secret-that-is-at-least-32-characters-long";
process.env.ANTHROPIC_API_KEY = "";
process.env.GEMINI_API_KEY = "";
process.env.AI_PROVIDER = "";

beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URI);
});

beforeEach(async () => {
    const { collections } = mongoose.connection;
    await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
});

afterAll(async () => {
    await mongoose.disconnect();
});
