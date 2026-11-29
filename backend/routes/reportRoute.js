import express from "express";
import { z } from "zod";
import authMiddleware from "../middleware/auth.js";
import materializeRecurring from "../middleware/materializeRecurring.js";
import { validate } from "../middleware/validate.js";
import { date } from "../validators/common.js";
import * as svc from "../services/reportService.js";

const MAX_SPAN_MS = 5 * 366 * 24 * 60 * 60 * 1000;
const rangeQuery = z
    .object({ from: date.optional(), to: date.optional() })
    .refine((q) => !q.from || !q.to || q.to >= q.from, "'to' must be on or after 'from'")
    .refine((q) => !q.from || !q.to || q.to - q.from <= MAX_SPAN_MS, "Choose a period of at most 5 years");

const router = express.Router();
router.use(authMiddleware, materializeRecurring);

router.get("/transactions.csv", validate({ query: rangeQuery }), async (req, res) => {
    const range = svc.resolveRange(req.valid.query);
    const csv = await svc.transactionsCsv(req.user._id, range);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="paisapilot-transactions.csv"');
    res.setHeader("Cache-Control", "no-store");
    res.send(csv);
});

router.get("/summary.pdf", validate({ query: rangeQuery }), async (req, res) => {
    const range = svc.resolveRange(req.valid.query);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="paisapilot-summary.pdf"');
    res.setHeader("Cache-Control", "no-store");
    await svc.summaryPdf(req.user._id, req.user.name, range, res);
});

export default router;
