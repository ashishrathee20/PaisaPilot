import * as budgets from "../services/budgetService.js";

export async function list(req, res) {
    const data = await budgets.listBudgets(req.user._id, req.valid.query);
    res.json({ success: true, data });
}

export async function create(req, res) {
    const budget = await budgets.createBudget(req.user._id, req.valid.body);
    res.status(201).json({ success: true, message: "Budget created", data: budget });
}

export async function update(req, res) {
    const budget = await budgets.updateBudget(req.user._id, req.valid.params.id, req.valid.body);
    res.json({ success: true, message: "Budget updated", data: budget });
}

export async function setStatus(req, res) {
    const budget = await budgets.setBudgetStatus(req.user._id, req.valid.params.id, req.valid.body.status);
    res.json({ success: true, message: budget.status === "paused" ? "Budget paused" : "Budget resumed", data: budget });
}

export async function archive(req, res) {
    await budgets.archiveBudget(req.user._id, req.valid.params.id);
    res.json({ success: true, message: "Budget archived" });
}

export async function suggestions(req, res) {
    res.json({ success: true, data: await budgets.suggestBudgets(req.user._id) });
}
