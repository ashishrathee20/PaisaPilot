import express from "express";
import authMiddleware from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../validators/common.js";
import { createRuleBody, ruleStatusBody, updateRuleBody } from "../validators/recurringValidators.js";
import * as svc from "../services/recurringService.js";

const router = express.Router();
router.use(authMiddleware);

router.get("/", async (req, res) => {
    res.json({ success: true, data: await svc.listRules(req.user._id) });
});

router.post("/", validate({ body: createRuleBody }), async (req, res) => {
    const rule = await svc.createRule(req.user._id, req.valid.body);
    res.status(201).json({ success: true, message: "Recurring rule created", data: rule });
});

router.put("/:id", validate({ params: idParams, body: updateRuleBody }), async (req, res) => {
    const rule = await svc.updateRule(req.user._id, req.valid.params.id, req.valid.body);
    res.json({ success: true, message: "Recurring rule updated", data: rule });
});

router.patch("/:id/status", validate({ params: idParams, body: ruleStatusBody }), async (req, res) => {
    const rule = await svc.setRuleStatus(req.user._id, req.valid.params.id, req.valid.body.status);
    const message = { active: "Rule resumed", paused: "Rule paused", cancelled: "Rule cancelled" }[rule.status];
    res.json({ success: true, message, data: rule });
});

export default router;
