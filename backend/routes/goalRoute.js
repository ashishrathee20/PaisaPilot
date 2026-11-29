import express from "express";
import authMiddleware from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../validators/common.js";
import {
    contributionBody,
    contributionParams,
    createGoalBody,
    listGoalsQuery,
    updateGoalBody,
} from "../validators/goalValidators.js";
import * as svc from "../services/goalService.js";

const router = express.Router();
router.use(authMiddleware);

router.get("/", validate({ query: listGoalsQuery }), async (req, res) => {
    res.json({ success: true, data: await svc.listGoals(req.user._id, req.valid.query) });
});

router.post("/", validate({ body: createGoalBody }), async (req, res) => {
    res.status(201).json({ success: true, message: "Goal created", data: await svc.createGoal(req.user._id, req.valid.body) });
});

router.put("/:id", validate({ params: idParams, body: updateGoalBody }), async (req, res) => {
    res.json({ success: true, message: "Goal updated", data: await svc.updateGoal(req.user._id, req.valid.params.id, req.valid.body) });
});

router.delete("/:id", validate({ params: idParams }), async (req, res) => {
    await svc.deleteGoal(req.user._id, req.valid.params.id);
    res.json({ success: true, message: "Goal deleted" });
});

router.post("/:id/contributions", validate({ params: idParams, body: contributionBody }), async (req, res) => {
    const goal = await svc.addContribution(req.user._id, req.valid.params.id, req.valid.body);
    res.status(201).json({ success: true, message: "Contribution added", data: goal });
});

router.delete("/:id/contributions/:contributionId", validate({ params: contributionParams }), async (req, res) => {
    const { id, contributionId } = req.valid.params;
    res.json({ success: true, message: "Contribution removed", data: await svc.removeContribution(req.user._id, id, contributionId) });
});

export default router;
