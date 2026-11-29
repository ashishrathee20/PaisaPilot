import { ApiError, GoogleGenAI } from "@google/genai";
import { AIProviderError } from "../errors.js";
import { logger } from "../../../lib/logger.js";

const REFUSAL_FINISH_REASONS = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"]);
// Errors where trying the next model in the list can help (overload, per-model quota, retired model).
const TRY_NEXT_MODEL = new Set(["unavailable", "rate_limit", "config"]);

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

/**
 * @param {{ apiKey: string, model: string }} options
 *   model may be a comma-separated list, tried in order when a model is overloaded,
 *   out of quota or retired, e.g. "gemini-3.8-flash,gemini-3.5-flash-lite".
 */
export function createGeminiProvider({ apiKey, model }) {
    const client = new GoogleGenAI({ apiKey, httpOptions: { timeout: 30_000 } });
    const models = String(model)
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean);

    async function callModel(name, { contents, config }) {
        let res;
        try {
            res = await client.models.generateContent({ model: name, contents, config });
        } catch (err) {
            throw toProviderError(err);
        }

        if (res.promptFeedback?.blockReason) return { text: "", refused: true };
        const finishReason = res.candidates?.[0]?.finishReason;
        if (REFUSAL_FINISH_REASONS.has(finishReason)) return { text: "", refused: true };
        return { text: (res.text ?? "").trim(), refused: false, truncated: finishReason === "MAX_TOKENS", model: name };
    }

    // Try each configured model in order until one succeeds.
    async function withFallback(request) {
        let lastError;
        for (const [i, name] of models.entries()) {
            try {
                return await callModel(name, request);
            } catch (err) {
                lastError = err;
                const hasNext = i < models.length - 1;
                if (!hasNext || !TRY_NEXT_MODEL.has(err.kind)) throw err;
                logger.warn({ model: name, kind: err.kind, next: models[i + 1] }, "Gemini model failed, trying next");
            }
        }
        throw lastError;
    }

    return {
        name: "gemini",
        model: models.join(","),
        chat({ system, messages, maxOutputTokens = 4096 }) {
            return withFallback({
                // Gemini calls the assistant role "model".
                contents: messages.map((m) => ({
                    role: m.role === "assistant" ? "model" : "user",
                    parts: [{ text: m.content }],
                })),
                config: { systemInstruction: system, maxOutputTokens, temperature: 0.3 },
            });
        },
        // Image + instructions -> JSON text (used for receipt scanning).
        extractJson({ prompt, image, maxOutputTokens = 2048 }) {
            return withFallback({
                contents: [{ role: "user", parts: [{ inlineData: { mimeType: image.mimeType, data: image.data } }, { text: prompt }] }],
                config: { responseMimeType: "application/json", temperature: 0, maxOutputTokens },
            });
        },
    };
}
