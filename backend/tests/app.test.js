import { describe, expect, it } from "vitest";
import request from "supertest";
import { app, registerUser } from "./helpers.js";

describe("platform", () => {
    it("exposes liveness and readiness checks", async () => {
        const health = await request(app).get("/api/health");
        expect(health.status).toBe(200);
        expect(health.body.status).toBe("ok");

        const ready = await request(app).get("/api/ready");
        expect(ready.status).toBe(200);
        expect(ready.body.database).toBe("connected");
    });

    it("sets security headers and hides the framework", async () => {
        const res = await request(app).get("/api/health");
        expect(res.headers["x-powered-by"]).toBeUndefined();
        expect(res.headers["x-content-type-options"]).toBe("nosniff");
        expect(res.headers["content-security-policy"]).toBeDefined();
    });

    it("only allows configured CORS origins", async () => {
        const allowed = await request(app).get("/api/health").set("Origin", "http://localhost:5173");
        expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:5173");

        const blocked = await request(app).get("/api/health").set("Origin", "https://evil.example");
        expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
    });

    it("returns consistent JSON errors for unknown routes and bad JSON", async () => {
        const missing = await request(app).get("/api/nope");
        expect(missing.status).toBe(404);
        expect(missing.body.success).toBe(false);

        const badJson = await request(app)
            .post("/api/user/login")
            .set("Content-Type", "application/json")
            .send("{not json");
        expect(badJson.status).toBe(400);
        expect(badJson.body.success).toBe(false);
    });

    it("reports AI Help as not configured instead of faking a reply", async () => {
        const user = await registerUser();
        const res = await user.post("/api/ai/chat", { messages: [{ role: "user", content: "hi" }] });
        expect(res.status).toBe(503);
        expect(res.body.success).toBe(false);
    });
});
