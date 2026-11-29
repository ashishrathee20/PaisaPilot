import express from 'express';

import { getDashboardOverview } from '../controllers/dashboardController.js';
import authMiddleware from '../middleware/auth.js';
import materializeRecurring from '../middleware/materializeRecurring.js';

const dashboardRouter = express.Router();

dashboardRouter.get("/", authMiddleware, materializeRecurring, getDashboardOverview);

export default dashboardRouter;