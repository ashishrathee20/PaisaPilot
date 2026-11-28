import dotenv from "dotenv";
import { z } from "zod";

// Tests provide their own environment (in-memory MongoDB, throwaway secrets),
// so the real backend/.env is never loaded under NODE_ENV=test.
if (process.env.NODE_ENV !== "test") {
    dotenv.config({ quiet: true });
}

const schema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    MONGO_URI: z
        .string({ error: "MONGO_URI is required (see backend/.env.example)" })
        .min(1, "MONGO_URI is required (see backend/.env.example)")
        .refine((v) => !v.includes("<"), "MONGO_URI still contains a <placeholder>"),
    JWT_SECRET: z
        .string({ error: "JWT_SECRET is required (see backend/.env.example)" })
        .min(32, "JWT_SECRET must be at least 32 characters"),
    JWT_EXPIRES_IN: z.string().default("24h"),
    // Comma-separated list of browser origins allowed to call the API.
    CORS_ORIGINS: z.string().default("http://localhost:5173"),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
    // AI Help. Leave AI_PROVIDER unset to auto-pick: Gemini if its key is set, else Claude.
    AI_PROVIDER: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["gemini", "claude"]).optional()),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.preprocess((v) => (v ? v : undefined), z.string().default("gemini-3.5-flash-lite,gemini-3.8-flash")),
    ANTHROPIC_API_KEY: z.string().optional(),
    CLAUDE_MODEL: z.preprocess((v) => (v ? v : undefined), z.string().default("claude-opus-5-5")),
});

const KEY_FOR = { gemini: "GEMINI_API_KEY", claude: "ANTHROPIC_API_KEY" };

// Which AI provider is usable, or why none is.
function resolveAI(d) {
    const has = { gemini: Boolean(d.GEMINI_API_KEY?.trim()), claude: Boolean(d.ANTHROPIC_API_KEY?.trim()) };
    if (d.AI_PROVIDER) {
        return has[d.AI_PROVIDER]
            ? { provider: d.AI_PROVIDER, missingKey: null }
            : { provider: null, missingKey: KEY_FOR[d.AI_PROVIDER] };
    }
    if (has.gemini) return { provider: "gemini", missingKey: null };
    if (has.claude) return { provider: "claude", missingKey: null };
    return { provider: null, missingKey: "GEMINI_API_KEY" };
}

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    // Fail fast with a readable message instead of crashing later at first use.
    console.error(`Invalid environment configuration:\n${problems}`);
    process.exit(1);
}

const data = parsed.data;

if (data.NODE_ENV === "test" && /mongodb\+srv|mongodb\.net/.test(data.MONGO_URI)) {
    // Safety net: tests wipe collections, so they must never touch a real cluster.
    throw new Error("Refusing to run tests against a remote MongoDB cluster.");
}

export const env = Object.freeze({
    ...data,
    isProduction: data.NODE_ENV === "production",
    isTest: data.NODE_ENV === "test",
    corsOrigins: data.CORS_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean),
    ai: Object.freeze(resolveAI(data)),
});
