import { describe, expect, it } from "vitest";
import { NetWorthSnapshot } from "../models/netWorthModels.js";
import { summarizeNetWorth } from "../services/netWorthService.js";
import { registerUser } from "./helpers.js";

describe("summarizeNetWorth", () => {
    const now = new Date(2026, 10, 29);
    it("totals assets and liabilities in paise, with allocation and gain/loss", () => {
        const s = summarizeNetWorth(
            [
                { kind: "asset", type: "bank", value: 150000.1, valuedAt: now },
                { kind: "asset", type: "investment", value: 120000, costBasis: 100000, valuedAt: now },
                { kind: "asset", type: "investment", value: 45000, costBasis: 50000, valuedAt: new Date(2026, 5, 1) },
                { kind: "liability", type: "loan", value: 80000.2, valuedAt: now },
            ],
            now,
        );
        expect(s.totals).toEqual({ assets: 315000.1, liabilities: 80000.2, net: 234999.9 });
        expect(s.allocation[0]).toMatchObject({ type: "investment", value: 165000 });
        expect(s.items[1]).toMatchObject({ gain: 20000, gainPercent: 20 });
        expect(s.items[2]).toMatchObject({ gain: -5000, gainPercent: -10, stale: true }); // valued > 90 days ago
        expect(s.investments).toEqual({ invested: 150000, currentValue: 165000, gain: 15000, gainPercent: 10 });
    });
});

describe("net worth API", () => {
    it("adds, updates and deletes items and keeps one snapshot per month", async () => {
        const user = await registerUser();
        const bank = (await user.post("/api/networth/items", { name: "HDFC savings", kind: "asset", type: "bank", value: 200000 })).body.data;
        await user.post("/api/networth/items", { name: "Nifty 50 index fund", kind: "asset", type: "investment", value: 110000, costBasis: 100000 });
        const loan = (await user.post("/api/networth/items", { name: "Bike loan", kind: "liability", type: "loan", value: 60000 })).body.data;

        let nw = (await user.get("/api/networth")).body.data;
        expect(nw.totals).toEqual({ assets: 310000, liabilities: 60000, net: 250000 });
        expect(nw.investments.gain).toBe(10000);
        expect(nw.history).toHaveLength(1);

        const updated = await user.put(`/api/networth/items/${bank._id}`, { value: 250000 });
        expect(new Date(updated.body.data.valuedAt) > new Date(bank.valuedAt) || updated.body.data.valuedAt === bank.valuedAt).toBe(true);
        await user.del(`/api/networth/items/${loan._id}`);

        nw = (await user.get("/api/networth")).body.data;
        expect(nw.totals.net).toBe(360000);
        expect(nw.history).toHaveLength(1); // same month -> same snapshot, updated
        expect(nw.history[0].net).toBe(360000);
        expect(await NetWorthSnapshot.countDocuments({ userId: user.id })).toBe(1);
    });

    it("validates kinds, types and amounts", async () => {
        const user = await registerUser();
        for (const bad of [
            { name: "X", kind: "asset", type: "loan", value: 1 },
            { name: "X", kind: "liability", type: "credit_card", value: -5 },
            { name: "X", kind: "liability", type: "loan", value: 100, costBasis: 50 },
            { name: "", kind: "asset", type: "cash", value: 1 },
            { name: "X", kind: "debt", type: "loan", value: 1 },
        ]) {
            expect((await user.post("/api/networth/items", bad)).status, JSON.stringify(bad)).toBe(400);
        }
    });

    it("isolates items between users", async () => {
        const alice = await registerUser();
        const bob = await registerUser();
        const item = (await alice.post("/api/networth/items", { name: "Gold", kind: "asset", type: "gold", value: 90000 })).body.data;
        expect((await bob.get("/api/networth")).body.data.totals.net).toBe(0);
        expect((await bob.put(`/api/networth/items/${item._id}`, { value: 1 })).status).toBe(404);
        const loan = (await alice.post("/api/networth/items", { name: "Loan", kind: "liability", type: "loan", value: 5 })).body.data;
        expect((await alice.put(`/api/networth/items/${loan._id}`, { type: "bank" })).status).toBe(400);
        expect((await bob.del(`/api/networth/items/${item._id}`)).status).toBe(404);
        expect((await alice.get("/api/networth")).body.data.totals.assets).toBe(90000);
    });
});
