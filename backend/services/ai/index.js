import { env } from "../../config/env.js";
import { createClaudeProvider } from "./providers/claude.js";
import { createGeminiProvider } from "./providers/gemini.js";

// Picks the AI provider from config. Business logic only sees { name, model, chat() },
// so switching providers is a .env change, not a code change.
//
// Every provider implements:
//   chat({ system: string, messages: [{ role: "user" | "assistant", content: string }], maxOutputTokens? })
//     -> Promise<{ text: string, refused: boolean, truncated?: boolean }>
//   and throws AIProviderError on failure.

let cached;
let testOverride;

export function getAIProvider() {
    if (testOverride !== undefined) return testOverride;
    if (cached !== undefined) return cached;

    const { provider } = env.ai;
    if (provider === "gemini") {
        cached = createGeminiProvider({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL });
    } else if (provider === "claude") {
        cached = createClaudeProvider({ apiKey: env.ANTHROPIC_API_KEY, model: env.CLAUDE_MODEL });
    } else {
        cached = null;
    }
    return cached;
}

/** Tests inject a fake provider; pass undefined to restore normal behaviour. */
export function setAIProviderForTests(provider) {
    testOverride = provider;
}
