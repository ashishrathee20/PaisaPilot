import { processDueRules } from "../services/recurringService.js";

// Before reading a user's transactions, generate any recurring entries that have
// become due, so lists, totals and budgets are always up to date. Cheap when nothing
// is due: one indexed query on (userId, status, nextRunDate).
export default async function materializeRecurring(req, res, next) {
    await processDueRules({ userId: req.user._id });
    next();
}
