import express from "express";
import authMiddleware from "../middleware/auth.js";
import materializeRecurring from "../middleware/materializeRecurring.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../validators/common.js";
import {
    budgetStatusBody,
    createBudgetBody,
    listBudgetsQuery,
    updateBudgetBody,
} from "../validators/budgetValidators.js";
import * as c from "../controllers/budgetController.js";

const budgetRouter = express.Router();
budgetRouter.use(authMiddleware, materializeRecurring);

budgetRouter.get("/", validate({ query: listBudgetsQuery }), c.list);
budgetRouter.get("/suggestions", c.suggestions);
budgetRouter.post("/", validate({ body: createBudgetBody }), c.create);
budgetRouter.put("/:id", validate({ params: idParams, body: updateBudgetBody }), c.update);
budgetRouter.patch("/:id/status", validate({ params: idParams, body: budgetStatusBody }), c.setStatus);
budgetRouter.delete("/:id", validate({ params: idParams }), c.archive);

export default budgetRouter;
