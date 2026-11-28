import jwt from "jsonwebtoken";
import User from "../models/userModel.js";
import { env } from "../config/env.js";

export default async function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ success: false, message: "Not authorized or token missing" });
    }
    const token = authHeader.slice("Bearer ".length).trim();

    let payload;
    try {
        payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
    } catch {
        return res.status(401).json({ success: false, message: "Token invalid or expired" });
    }

    const user = await User.findById(payload.id).select("-password");
    if (!user) {
        return res.status(401).json({ success: false, message: "User not found" });
    }
    req.user = user;
    next();
}
