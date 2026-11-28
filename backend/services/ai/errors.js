// Provider-neutral AI error, so the controller doesn't depend on any one SDK.
//   kind: "auth" | "rate_limit" | "unavailable" | "config" | "unknown"
export class AIProviderError extends Error {
    constructor(kind, message, cause) {
        super(message);
        this.name = "AIProviderError";
        this.kind = kind;
        this.cause = cause;
    }
}
