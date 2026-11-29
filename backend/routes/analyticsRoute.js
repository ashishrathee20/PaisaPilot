import express from "express";
import { z } from "zod";
import authMiddleware from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import * as svc from "../services/analyticsService.js";

const router = express.Router();
router.use(authMiddleware);

router.get(
    "/overview",
    validate({ query: z.object({ months: z.coerce.number().int().min(3).max(24).default(12) }) }),
    async (req, res) => {
        res.json({ success: true, data: await svc.overview(req.user._id, req.valid.query) });
    },
);

router.get(
    "/forecast",
    validate({ query: z.object({ horizon: z.coerce.number().int().refine((h) => [30, 60, 90].includes(h), "Horizon must be 30, 60 or 90 days").default(30) }) }),
    async (req, res) => {
        res.json({ success: true, data: await svc.forecast(req.user._id, req.valid.query) });
    },
);

export default router;
