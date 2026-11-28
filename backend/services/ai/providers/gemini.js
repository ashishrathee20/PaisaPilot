import { ApiError, GoogleGenAI } from "@google/genai";
import { AIProviderError } from "../errors.js";

const REFUSAL_FINISH_REASONS = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"]);

function toProviderError(err) {
    if (err instanceof ApiError) {
        const msg = String(err.message || "");
        if (err.status === 401 || err.status === 403 || /API key not valid|API_KEY_INVALID/i.test(msg)) {
            return new AIProviderError("auth", "Gemini rejected the API key", err);
        }
        if (err.status === 429) return new AIProviderError("rate_limit", "Gemini rate limit reached", err);
        if (err.status === 404) return new AIProviderError("config", "Gemini model not found (check GEMINI_MODEL)", err);
        if (err.status >= 500) return new AIProviderError("unavailable", `Gemini error ${err.status}`, err);
        return new AIProviderError("unknown", `Gemini error ${err.status}: ${msg.slice(0, 200)}`, err);
    }
    // fetch failures, DNS, timeouts
    return new AIProviderError("unavailable", `Could not reach Gemini: ${err?.message ?? err}`, err);
}

export function createGeminiProvider({ apiKey, model }) {
    const client = new GoogleGenAI({ apiKey, httpOptions: { timeout: 30_000 } });

    return {
        name: "gemini",
        model,
        async chat({ system, messages, maxOutputTokens = 4096 }) {
            let res;
            try {
                res = await client.models.generateContent({
                    model,
                    // Gemini calls the assistant role "model".
                    contents: messages.map((m) => ({
                        role: m.role === "assistant" ? "model" : "user",
                        parts: [{ text: m.content }],
                    })),
                    config: { systemInstruction: system, maxOutputTokens, temperature: 0.3 },
                });
            } catch (err) {
                throw toProviderError(err);
            }

            if (res.promptFeedback?.blockReason) return { text: "", refused: true };
            const finishReason = res.candidates?.[0]?.finishReason;
            if (REFUSAL_FINISH_REASONS.has(finishReason)) return { text: "", refused: true };

            return { text: (res.text ?? "").trim(), refused: false, truncated: finishReason === "MAX_TOKENS" };
        },
    };
}
