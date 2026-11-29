import { describe, expect, it } from "vitest";
import { registerUser } from "./helpers.js";

const inMonths = (n) => {
    const d = new Date();
    d.setMonth(d.getMonth() + n);
    return d.toISOString();
};

describe("savings goals API", () => {
    it("creates a goal, tracks contributions and computes progress", async () => {
        const user = await registerUser();
        const created = await user.post("/api/goals", { name: "Emergency fund", targetAmount: 100000, targetDate: inMonths(10), priority: 1 });
        expect(created.status).toBe(201);
        const id = created.body.data._id;

        await user.post(`/api/goals/${id}/contributions`, { amount: 15000.5, date: new Date().toISOString(), note: "Bonus" });
        const res = await user.post(`/api/goals/${id}/contributions`, { amount: 4999.5, date: new Date().toISOString() });
        expect(res.status).toBe(201);
        expect(res.body.data.progress).toMatchObject({ saved: 20000, remaining: 80000, percent: 20, achieved: false, contributionCount: 2 });
        expect(res.body.data.progress.requiredMonthly).toBeGreaterThan(0);

        const list = (await user.get("/api/goals")).body.data;
        expect(list.summary).toEqual({ totalSaved: 20000, totalTarget: 100000 });

        const cid = res.body.data.contributions[0]._id;
        const removed = await user.del(`/api/goals/${id}/contributions/${cid}`);
        expect(removed.body.data.progress.contributionCount).toBe(1);
    });

    it("updates, archives and deletes goals", async () => {
        const user = await registerUser();
        const { body } = await user.post("/api/goals", { name: "Laptop", targetAmount: 80000 });
        const id = body.data._id;
        expect((await user.put(`/api/goals/${id}`, { targetAmount: 90000 })).body.data.targetAmount).toBe(90000);
        await user.put(`/api/goals/${id}`, { status: "archived" });
        expect((await user.get("/api/goals")).body.data.goals).toHaveLength(0);
        expect((await user.get("/api/goals?includeArchived=true")).body.data.goals).toHaveLength(1);
        expect((await user.del(`/api/goals/${id}`)).status).toBe(200);
        expect((await user.get("/api/goals?includeArchived=true")).body.data.goals).toHaveLength(0);
    });

    it("validates input", async () => {
        const user = await registerUser();
        expect((await user.post("/api/goals", { name: "", targetAmount: 100 })).status).toBe(400);
        expect((await user.post("/api/goals", { name: "X", targetAmount: 0 })).status).toBe(400);
        expect((await user.post("/api/goals", { name: "X", targetAmount: 100, priority: 7 })).status).toBe(400);
        const { body } = await user.post("/api/goals", { name: "Trip", targetAmount: 50000 });
        expect((await user.post(`/api/goals/${body.data._id}/contributions`, { amount: -5, date: new Date().toISOString() })).status).toBe(400);
        expect((await user.post(`/api/goals/${body.data._id}/contributions`, { amount: 5, date: inMonths(2) })).status).toBe(400);
    });

    it("isolates goals between users", async () => {
        const alice = await registerUser();
        const bob = await registerUser();
        const { body } = await alice.post("/api/goals", { name: "Bike", targetAmount: 120000 });
        const id = body.data._id;
        expect((await bob.get("/api/goals")).body.data.goals).toHaveLength(0);
        expect((await bob.put(`/api/goals/${id}`, { name: "Mine now" })).status).toBe(404);
        expect((await bob.post(`/api/goals/${id}/contributions`, { amount: 10, date: new Date().toISOString() })).status).toBe(404);
        expect((await bob.del(`/api/goals/${id}`)).status).toBe(404);
        expect((await alice.get("/api/goals")).body.data.goals[0].name).toBe("Bike");
    });
});
