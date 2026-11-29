import Anthropic from "@anthropic-ai/sdk";
import { AIProviderError } from "../errors.js";

function toProviderError(err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
        return new AIProviderError("auth", "Anthropic rejected the API key", err);
    }
    if (err instanceof Anthropic.RateLimitError) return new AIProviderError("rate_limit", "Anthropic rate limit reached", err);
    if (err instanceof Anthropic.NotFoundError) return new AIProviderError("config", "Claude model not found", err);
    // APIConnectionError is a subclass of APIError, so check it first.
    if (err instanceof Anthropic.APIConnectionError) {
        return new AIProviderError("unavailable", `Could not reach Anthropic: ${err.message}`, err);
    }
    if (err instanceof Anthropic.APIError) {
        const kind = err.status >= 500 ? "unavailable" : "unknown";
        return new AIProviderError(kind, `Anthropic error ${err.status}: ${err.message}`, err);
    }
    return new AIProviderError("unknown", String(err?.message ?? err), err);
}

export function createClaudeProvider({ apiKey, model }) {
    const client = new Anthropic({ apiKey });

    async function send({ system, messages, maxOutputTokens }) {
        let res;
        try {
            res = await client.beta.messages.create({
                model,
                max_tokens: maxOutputTokens,
                output_config: { effort: "low" },
                // On a safety decline, the API retries on a fallback model.
                betas: ["server-side-fallback-2026-07-01"],
                fallbacks: "default",
                ...(system ? { system } : {}),
                messages,
            });
        } catch (err) {
            throw toProviderError(err);
        }
        if (res.stop_reason === "refusal") return { text: "", refused: true };
        const text = res.content
            .filter((b) => b.type === "text")
            .map((b) => b.text)
            .join("")
            .trim();
        return { text, refused: false, truncated: res.stop_reason === "max_tokens" };
    }

    return {
        name: "claude",
        model,
        chat({ system, messages, maxOutputTokens = 16000 }) {
            return send({ system, messages, maxOutputTokens });
        },
        // Image + instructions -> JSON text (used for receipt scanning).
        extractJson({ prompt, image, maxOutputTokens = 4096 }) {
            return send({
                maxOutputTokens,
                messages: [
                    {
                        role: "user",
                        content: [
                            { type: "image", source: { type: "base64", media_type: image.mimeType, data: image.data } },
                            { type: "text", text: `${prompt}\nRespond with the JSON object only.` },
                        ],
                    },
                ],
            });
        },
    };
}
