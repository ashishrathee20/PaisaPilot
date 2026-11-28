import express from "express";
import { chatWithAssistant } from "../controllers/aiController.js";
import authMiddleware from "../middleware/auth.js";
import { aiLimiter } from "../middleware/rateLimiters.js";

const aiRouter = express.Router();

aiRouter.post("/chat", authMiddleware, aiLimiter, chatWithAssistant);

export default aiRouter;
