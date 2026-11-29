import express from "express";
import multer from "multer";
import { z } from "zod";
import authMiddleware from "../middleware/auth.js";
import { uploadLimiter } from "../middleware/rateLimiters.js";
import { badRequest } from "../lib/errors.js";
import * as svc from "../services/importService.js";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["text/csv", "application/vnd.ms-excel", "text/plain", "application/csv", "application/octet-stream"]);

// Files are kept in memory only (never written to disk) and limited in size and type.
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_BYTES, files: 1, fields: 5 },
    fileFilter: (req, file, cb) => {
        const okName = /\.csv$/i.test(file.originalname);
        if (!okName || !ALLOWED_TYPES.has(file.mimetype)) return cb(badRequest("Upload a .csv file."));
        cb(null, true);
    },
});

const single = (req, res, next) =>
    upload.single("file")(req, res, (err) => {
        if (err instanceof multer.MulterError) {
            return next(badRequest(err.code === "LIMIT_FILE_SIZE" ? "The file is larger than 2 MB." : err.message));
        }
        if (err) return next(err);
        if (!req.file) return next(badRequest("Attach a CSV file in the 'file' field."));
        next();
    });

const column = z.string().trim().max(100).nullable().optional();
const mappingSchema = z.object({
    date: z.string().trim().min(1, "Choose the date column").max(100),
    description: column,
    amount: column,
    debit: column,
    credit: column,
    type: column,
    category: column,
    dateFormat: z.enum(["DMY", "MDY", "YMD"]).default("DMY"),
    amountSign: z.enum(["negativeIsExpense", "allExpense", "allIncome"]).default("negativeIsExpense"),
});

const router = express.Router();
router.use(authMiddleware, uploadLimiter);

router.post("/preview", single, (req, res) => {
    // Optional: preview with the columns the user picked instead of the detected ones.
    let mapping;
    if (req.body.mapping) {
        try {
            const parsed = mappingSchema.safeParse(JSON.parse(req.body.mapping));
            if (parsed.success) mapping = parsed.data;
        } catch {
            /* fall back to the detected mapping */
        }
    }
    res.json({ success: true, data: svc.preview(req.file.buffer, mapping) });
});

router.post("/commit", single, async (req, res) => {
    let raw;
    try {
        raw = JSON.parse(req.body.mapping ?? "{}");
    } catch {
        throw badRequest("Column mapping is not valid JSON.");
    }
    const parsed = mappingSchema.safeParse(raw);
    if (!parsed.success) throw badRequest(parsed.error.issues[0].message);
    const summary = await svc.commit(req.user._id, req.file.buffer, parsed.data);
    res.status(201).json({ success: true, message: `Imported ${summary.imported} transactions`, data: summary });
});

export default router;
