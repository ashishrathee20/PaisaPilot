import express from "express";
import { getCurrentUser, loginUser, registerUser, updatePassword, updateProfile } from "../controllers/userController.js";
import authMiddleware from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { authLimiter } from "../middleware/rateLimiters.js";
import { loginBody, passwordBody, profileBody, registerBody } from "../validators/userValidators.js";

const userRouter = express.Router();

userRouter.post("/register", authLimiter, validate({ body: registerBody }), registerUser);
userRouter.post("/login", authLimiter, validate({ body: loginBody }), loginUser);

// protected routes
userRouter.get("/me", authMiddleware, getCurrentUser);
userRouter.put("/profile", authMiddleware, validate({ body: profileBody }), updateProfile);
userRouter.put("/password", authMiddleware, authLimiter, validate({ body: passwordBody }), updatePassword);

export default userRouter;
