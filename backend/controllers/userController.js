import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/userModel.js";
import { env } from "../config/env.js";
import { conflict, notFound, unauthorized } from "../lib/errors.js";

const BCRYPT_ROUNDS = 12;

const createToken = (userId) =>
    jwt.sign({ id: String(userId) }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN, algorithm: "HS256" });

const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email });

// Bodies below come from req.valid (validated + sanitised by zod), never raw req.body.

export async function registerUser(req, res) {
    const { name, email, password } = req.valid.body;
    if (await User.exists({ email })) throw conflict("User already present");

    const hashed = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await User.create({ name, email, password: hashed });
    res.status(201).json({ success: true, token: createToken(user._id), user: publicUser(user) });
}

export async function loginUser(req, res) {
    const { email, password } = req.valid.body;
    const user = await User.findOne({ email });
    // Same message whether the email or the password is wrong, so accounts can't be enumerated.
    if (!user || !(await bcrypt.compare(password, user.password))) {
        throw unauthorized("Invalid email or password");
    }
    res.json({ success: true, token: createToken(user._id), user: publicUser(user) });
}

export async function getCurrentUser(req, res) {
    const user = await User.findById(req.user._id).select("name email");
    if (!user) throw notFound("User not found");
    res.json({ success: true, user });
}

export async function updateProfile(req, res) {
    const { name, email } = req.valid.body;
    if (await User.exists({ email, _id: { $ne: req.user._id } })) throw conflict("Email already in use.");

    const user = await User.findByIdAndUpdate(
        req.user._id,
        { name, email },
        { returnDocument: "after", runValidators: true, select: "name email" },
    );
    res.json({ success: true, user });
}

export async function updatePassword(req, res) {
    const { currentPassword, newPassword } = req.valid.body;
    const user = await User.findById(req.user._id).select("password");
    if (!user) throw notFound("User not found.");
    if (!(await bcrypt.compare(currentPassword, user.password))) {
        throw unauthorized("Current Password is incorrect.");
    }
    user.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await user.save();
    res.json({ success: true, message: "Password changed" });
}
