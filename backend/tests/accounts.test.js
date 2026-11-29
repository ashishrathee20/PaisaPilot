import { beforeAll, describe, expect, it } from "vitest";
import { Account } from "../models/accountModels.js";
import { ensureDefaultAccount } from "../services/accountService.js";
import { registerUser } from "./helpers.js";

beforeAll(async () => {
    await Account.init(); // partial unique index on the default account
});

const today = () => new Date().toISOString();
const byName = (list, name) => list.find((a) => a.name === name);

describe("accounts and transfers", () => {
    it("creates a default account and counts existing (untagged) transactions towards it", async () => {
        const user = await registerUser();
        await user.post("/api/income/add", { description: "Salary", amount: 60000, category: "Salary", date: today() });
        await user.post("/api/expense/add", { description: "Rent", amount: 18000, category: "Housing", date: today() });

        const { accounts, total } = (await user.get("/api/accounts")).body.data;
        expect(accounts).toHaveLength(1);
        expect(accounts[0]).toMatchObject({ name: "Main account", isDefault: true, balance: 42000 });
        expect(total).toBe(42000);
    });

    it("moves money between accounts without counting it as income or spending", async () => {
        const user = await registerUser();
        await user.post("/api/income/add", { description: "Salary", amount: 50000, category: "Salary", date: today() });
        const main = (await user.get("/api/accounts")).body.data.accounts[0];
        const cash = (await user.post("/api/accounts", { name: "Cash wallet", type: "cash", openingBalance: 500.5 })).body.data;

        const t = await user.post("/api/accounts/transfers", { fromAccountId: main._id, toAccountId: cash._id, amount: 2000, date: today(), note: "ATM" });
        expect(t.status).toBe(201);
        // An expense paid from the cash wallet
        expect((await user.post("/api/expense/add", { description: "Vegetables", amount: 300.25, category: "Food", date: today(), accountId: cash._id })).status).toBe(201);

        const { accounts, total } = (await user.get("/api/accounts")).body.data;
        expect(byName(accounts, "Main account").balance).toBe(48000);
        expect(byName(accounts, "Cash wallet").balance).toBe(2200.25); // 500.50 + 2000 - 300.25
        // Invariant: total = opening balances + income - expenses (transfers net to zero)
        expect(total).toBe(500.5 + 50000 - 300.25);

        // The transfer is not income or spending
        const dash = (await user.get("/api/dashboard")).body.data;
        expect(dash).toMatchObject({ monthlyIncome: 50000, monthlyExpense: 300.25 });

        // Deleting the transfer reverses it
        await user.del(`/api/accounts/transfers/${t.body.data._id}`);
        const after = (await user.get("/api/accounts")).body.data.accounts;
        expect(byName(after, "Main account").balance).toBe(50000);
    });

    it("keeps exactly one default account, even under concurrent first requests", async () => {
        const user = await registerUser();
        const results = await Promise.all(Array.from({ length: 5 }, () => ensureDefaultAccount(user.id)));
        expect(new Set(results.map((a) => String(a._id))).size).toBe(1);
        expect(await Account.countDocuments({ userId: user.id, isDefault: true })).toBe(1);

        const other = (await user.post("/api/accounts", { name: "Savings", type: "bank" })).body.data;
        await user.patch(`/api/accounts/${other._id}/default`, {});
        const list = (await user.get("/api/accounts")).body.data.accounts;
        expect(list.filter((a) => a.isDefault).map((a) => a.name)).toEqual(["Savings"]);
        // The default can't be archived; a non-default can
        expect((await user.del(`/api/accounts/${other._id}`)).status).toBe(409);
        const main = byName(list, "Main account");
        expect((await user.del(`/api/accounts/${main._id}`)).status).toBe(200);
        expect((await user.get("/api/accounts")).body.data.accounts).toHaveLength(1);
    });

    it("validates transfers", async () => {
        const user = await registerUser();
        const main = (await user.get("/api/accounts")).body.data.accounts[0];
        expect((await user.post("/api/accounts/transfers", { fromAccountId: main._id, toAccountId: main._id, amount: 10, date: today() })).status).toBe(400);
        expect((await user.post("/api/accounts/transfers", { fromAccountId: main._id, toAccountId: "507f1f77bcf86cd799439011", amount: 10, date: today() })).status).toBe(400);
        const b = (await user.post("/api/accounts", { name: "B" })).body.data;
        expect((await user.post("/api/accounts/transfers", { fromAccountId: main._id, toAccountId: b._id, amount: 0, date: today() })).status).toBe(400);
    });

    it("never lets a user touch or tag another user's accounts", async () => {
        const alice = await registerUser();
        const bob = await registerUser();
        const aliceMain = (await alice.get("/api/accounts")).body.data.accounts[0];
        const bobMain = (await bob.get("/api/accounts")).body.data.accounts[0];

        expect((await bob.put(`/api/accounts/${aliceMain._id}`, { name: "Hacked" })).status).toBe(404);
        expect((await bob.patch(`/api/accounts/${aliceMain._id}/default`, {})).status).toBe(404);
        // Bob can't move money into or out of Alice's account
        expect((await bob.post("/api/accounts/transfers", { fromAccountId: bobMain._id, toAccountId: aliceMain._id, amount: 100, date: today() })).status).toBe(400);
        // Bob can't record an expense against Alice's account
        expect((await bob.post("/api/expense/add", { description: "x", amount: 1, category: "Food", date: today(), accountId: aliceMain._id })).status).toBe(400);
        expect((await alice.get("/api/accounts")).body.data.accounts[0]).toMatchObject({ name: "Main account", balance: 0 });
    });
});
