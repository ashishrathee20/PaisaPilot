import express from "express";
import { z } from "zod";
import authMiddleware from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { date, idParams, shortText } from "../validators/common.js";
import { roundRupees } from "../utils/money.js";
import { ASSET_TYPES, LIABILITY_TYPES } from "../models/netWorthModels.js";
import * as svc from "../services/netWorthService.js";

const money = z.coerce.number().refine(Number.isFinite, "Must be a number").min(0, "Can't be negative").max(1e12).transform(roundRupees);
const typeOk = (v) => (v.kind === "asset" ? ASSET_TYPES : LIABILITY_TYPES).includes(v.type);

const createBody = z
    .object({
        name: shortText("Name", 80),
        kind: z.enum(["asset", "liability"]),
        type: z.string(),
        value: money,
        costBasis: money.nullable().optional(),
        quantity: z.coerce.number().min(0).max(1e9).nullable().optional(),
        valuedAt: date.optional(),
        notes: z.string().trim().max(200).optional(),
    })
    .refine(typeOk, { message: "That type doesn't match an asset/liability", path: ["type"] })
    .refine((v) => v.kind === "asset" || v.costBasis == null, { message: "Cost basis applies to assets only", path: ["costBasis"] });

// kind is fixed after creation; type is validated against the stored kind in the service-free way below.
const updateBody = z
    .object({
        name: shortText("Name", 80).optional(),
        type: z.string().optional(),
        value: money.optional(),
        costBasis: money.nullable().optional(),
        quantity: z.coerce.number().min(0).max(1e9).nullable().optional(),
        valuedAt: date.optional(),
        notes: z.string().trim().max(200).optional(),
    })
    .refine((v) => Object.keys(v).length > 0, "Nothing to update")
    .refine((v) => !v.type || [...ASSET_TYPES, ...LIABILITY_TYPES].includes(v.type), { message: "Unknown type", path: ["type"] });

const router = express.Router();
router.use(authMiddleware);

router.get("/", async (req, res) => {
    res.json({ success: true, data: await svc.getNetWorth(req.user._id) });
});
router.post("/items", validate({ body: createBody }), async (req, res) => {
    res.status(201).json({ success: true, message: "Added", data: await svc.createItem(req.user._id, req.valid.body) });
});
router.put("/items/:id", validate({ params: idParams, body: updateBody }), async (req, res) => {
    res.json({ success: true, message: "Updated", data: await svc.updateItem(req.user._id, req.valid.params.id, req.valid.body) });
});
router.delete("/items/:id", validate({ params: idParams }), async (req, res) => {
    await svc.deleteItem(req.user._id, req.valid.params.id);
    res.json({ success: true, message: "Deleted" });
});

export default router;
