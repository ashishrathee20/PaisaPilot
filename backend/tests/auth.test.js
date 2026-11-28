import { describe, expect, it } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import User from "../models/userModel.js";
import { app, registerUser } from "./helpers.js";

describe("authentication", () => {
    it("registers a user and stores only a bcrypt hash", async () => {
        const user = await registerUser({ email: "asha@example.com" });
        expect(user.token).toBeTruthy();

        const stored = await User.findOne({ email: "asha@example.com" });
        expect(stored.password).not.toBe(user.password);
        expect(stored.password).toMatch(/^\$2[aby]\$12\$/);
    });

    it("rejects duplicate emails, bad emails and short passwords", async () => {
        await registerUser({ email: "dup@example.com" });
        const dup = await request(app).post("/api/user/register").send({ name: "X", email: "dup@example.com", password: "password123" });
        expect(dup.status).toBe(409);

        const badEmail = await request(app).post("/api/user/register").send({ name: "X", email: "nope", password: "password123" });
        expect(badEmail.status).toBe(400);

        const shortPw = await request(app).post("/api/user/register").send({ name: "X", email: "s@example.com", password: "short" });
        expect(shortPw.status).toBe(400);
    });

    it("logs in with correct credentials and gives one message for any failure", async () => {
        const user = await registerUser();
        const ok = await request(app).post("/api/user/login").send({ email: user.email, password: user.password });
        expect(ok.status).toBe(200);
        expect(ok.body.token).toBeTruthy();
        expect(ok.body.user).not.toHaveProperty("password");

        const wrongPw = await request(app).post("/api/user/login").send({ email: user.email, password: "wrong-password" });
        const noUser = await request(app).post("/api/user/login").send({ email: "ghost@example.com", password: "whatever1" });
        expect(wrongPw.status).toBe(401);
        expect(noUser.status).toBe(401);
        expect(wrongPw.body.message).toBe(noUser.body.message);
    });

    it("blocks NoSQL operator injection in login", async () => {
        await registerUser({ email: "victim@example.com" });
        const res = await request(app).post("/api/user/login").send({ email: { $ne: null }, password: { $ne: null } });
        expect(res.status).toBe(400);
    });

    it("protects routes and rejects forged or expired tokens", async () => {
        expect((await request(app).get("/api/user/me")).status).toBe(401);

        const forged = jwt.sign({ id: "507f1f77bcf86cd799439011" }, "some-other-secret-value-that-is-long-enough");
        expect((await request(app).get("/api/user/me").set("Authorization", `Bearer ${forged}`)).status).toBe(401);

        const user = await registerUser();
        const expired = jwt.sign({ id: user.id, exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET);
        expect((await request(app).get("/api/user/me").set("Authorization", `Bearer ${expired}`)).status).toBe(401);

        const me = await user.get("/api/user/me");
        expect(me.status).toBe(200);
        expect(me.body.user.email).toBe(user.email);
    });

    it("changes the password only with the current password", async () => {
        const user = await registerUser();
        const wrong = await user.put("/api/user/password", { currentPassword: "nope-nope", newPassword: "new-password-1" });
        expect(wrong.status).toBe(401);

        const ok = await user.put("/api/user/password", { currentPassword: user.password, newPassword: "new-password-1" });
        expect(ok.status).toBe(200);
        const login = await request(app).post("/api/user/login").send({ email: user.email, password: "new-password-1" });
        expect(login.status).toBe(200);
    });
});
