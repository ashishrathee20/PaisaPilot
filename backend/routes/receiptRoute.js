import express from "express";
import multer from "multer";
import authMiddleware from "../middleware/auth.js";
import { aiLimiter } from "../middleware/rateLimiters.js";
import { badRequest } from "../lib/errors.js";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import { getAIProvider } from "../services/ai/index.js";
import { AIProviderError } from "../services/ai/errors.js";
import { MAX_IMAGE_BYTES, scanReceipt } from "../services/receiptService.js";

// Images stay in memory for the duration of the request and are never stored.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 2 } });

const router = express.Router();
router.use(authMiddleware);

router.post(
    "/scan",
    aiLimiter,
    (req, res, next) =>
        upload.single("image")(req, res, (err) => {
            if (err instanceof multer.MulterError) {
                return next(badRequest(err.code === "LIMIT_FILE_SIZE" ? "The photo is larger than 5 MB." : err.message));
            }
            if (err) return next(err);
            if (!req.file) return next(badRequest("Attach a photo in the 'image' field."));
            next();
        }),
    async (req, res) => {
        const provider = getAIProvider();
        if (!provider?.extractJson) {
            return res.status(503).json({
                success: false,
                message: `Receipt scanning needs AI to be configured (${env.ai.missingKey ?? "GEMINI_API_KEY"} in backend/.env). You can still add the expense manually.`,
            });
        }
        try {
            const data = await scanReceipt(provider, req.file.buffer);
            res.json({ success: true, data });
        } catch (err) {
            if (!(err instanceof AIProviderError)) throw err;
            logger.error({ kind: err.kind, err: err.message }, "Receipt scan failed");
            const status = err.kind === "rate_limit" ? 429 : err.kind === "auth" || err.kind === "config" ? 503 : 502;
            res.status(status).json({ success: false, message: "Couldn't reach the AI service to read the receipt. Please try again or enter it manually." });
        }
    },
);

export default router;
