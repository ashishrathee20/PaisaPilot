import express from "express";
import { z } from "zod";
import authMiddleware from "../middleware/auth.js";
import materializeRecurring from "../middleware/materializeRecurring.js";
import { validate } from "../middleware/validate.js";
import { amount, date, idParams, objectId, shortText } from "../validators/common.js";
import { roundRupees } from "../utils/money.js";
import { ACCOUNT_TYPES } from "../models/accountModels.js";
import * as svc from "../services/accountService.js";

const opening = z.coerce.number().refine(Number.isFinite, "Must be a number").min(-1e12).max(1e12).transform(roundRupees);

const createBody = z.object({
    name: shortText("Name", 60),
    type: z.enum(ACCOUNT_TYPES).default("bank"),
    openingBalance: opening.default(0),
});
const updateBody = z
    .object({ name: shortText("Name", 60).optional(), type: z.enum(ACCOUNT_TYPES).optional(), openingBalance: opening.optional() })
    .refine((v) => Object.keys(v).length > 0, "Nothing to update");
const transferBody = z.object({
    fromAccountId: objectId,
    toAccountId: objectId,
    amount,
    date,
    note: z.string().trim().max(120).optional(),
});

const router = express.Router();
router.use(authMiddleware);

router.get("/", materializeRecurring, async (req, res) => {
    res.json({ success: true, data: await svc.listAccounts(req.user._id, { includeArchived: req.query.includeArchived === "true" }) });
});
router.post("/", validate({ body: createBody }), async (req, res) => {
    res.status(201).json({ success: true, message: "Account added", data: await svc.createAccount(req.user._id, req.valid.body) });
});
router.get("/transfers", async (req, res) => {
    res.json({ success: true, data: await svc.listTransfers(req.user._id) });
});
router.post("/transfers", validate({ body: transferBody }), async (req, res) => {
    res.status(201).json({ success: true, message: "Transfer recorded", data: await svc.createTransfer(req.user._id, req.valid.body) });
});
router.delete("/transfers/:id", validate({ params: idParams }), async (req, res) => {
    await svc.deleteTransfer(req.user._id, req.valid.params.id);
    res.json({ success: true, message: "Transfer deleted" });
});
router.put("/:id", validate({ params: idParams, body: updateBody }), async (req, res) => {
    res.json({ success: true, message: "Account updated", data: await svc.updateAccount(req.user._id, req.valid.params.id, req.valid.body) });
});
router.patch("/:id/default", validate({ params: idParams }), async (req, res) => {
    res.json({ success: true, message: "Default account changed", data: await svc.setDefault(req.user._id, req.valid.params.id) });
});
router.delete("/:id", validate({ params: idParams }), async (req, res) => {
    await svc.archiveAccount(req.user._id, req.valid.params.id);
    res.json({ success: true, message: "Account archived" });
});

export default router;
