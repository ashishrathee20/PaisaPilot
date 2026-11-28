import express from 'express';

import { chatWithAssistant } from '../controllers/aiController.js';
import authMiddleware from '../middleware/auth.js';

const aiRouter = express.Router();

aiRouter.post("/chat", authMiddleware, chatWithAssistant);

export default aiRouter;
