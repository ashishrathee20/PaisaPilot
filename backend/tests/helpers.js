import request from "supertest";
import { createApp } from "../app.js";

export const app = createApp();

let counter = 0;

// Registers a fresh user and returns an authenticated supertest agent-like helper.
export async function registerUser(overrides = {}) {
    counter += 1;
    const body = {
        name: `User ${counter}`,
        email: `user${counter}-${Date.now()}@example.com`,
        password: "correct-horse-battery",
        ...overrides,
    };
    const res = await request(app).post("/api/user/register").send(body);
    if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
    const auth = { Authorization: `Bearer ${res.body.token}` };
    return {
        ...body,
        token: res.body.token,
        id: res.body.user.id,
        get: (url) => request(app).get(url).set(auth),
        post: (url, data) => request(app).post(url).set(auth).send(data),
        put: (url, data) => request(app).put(url).set(auth).send(data),
        del: (url) => request(app).delete(url).set(auth),
        patch: (url, data) => request(app).patch(url).set(auth).send(data),
        upload: (url, buffer, filename = "statement.csv", fields = {}) => {
            let req = request(app).post(url).set(auth).attach("file", buffer, { filename, contentType: "text/csv" });
            for (const [k, v] of Object.entries(fields)) req = req.field(k, typeof v === "string" ? v : JSON.stringify(v));
            return req;
        },
    };
}
