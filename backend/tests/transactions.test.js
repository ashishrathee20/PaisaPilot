import { describe, expect, it } from "vitest";
import request from "supertest";
import XLSX from "xlsx";
import { app, registerUser } from "./helpers.js";

const sample = (over = {}) => ({
    description: "Groceries",
    amount: 1250.5,
    category: "Food",
    date: new Date().toISOString(),
    ...over,
});

describe.each([
    ["income", "Income"],
    ["expense", "Expense"],
])("%s API", (kind, label) => {
    it("creates, lists, updates and deletes the user's own records", async () => {
        const user = await registerUser();

        const created = await user.post(`/api/${kind}/add`, sample());
        expect(created.status).toBe(201);
        const id = created.body.data._id;

        const list = await user.get(`/api/${kind}/get`);
        expect(list.status).toBe(200);
        expect(list.body).toHaveLength(1);
        expect(list.body[0]).toMatchObject({ description: "Groceries", amount: 1250.5, category: "Food" });

        const updated = await user.put(`/api/${kind}/update/${id}`, { amount: 999, category: "Other" });
        expect(updated.status).toBe(200);
        expect(updated.body.data).toMatchObject({ amount: 999, category: "Other" });

        const removed = await user.del(`/api/${kind}/delete/${id}`);
        expect(removed.status).toBe(200);
        expect((await user.get(`/api/${kind}/get`)).body).toHaveLength(0);
    });

    it("validates input and strips unknown fields", async () => {
        const user = await registerUser();
        for (const bad of [
            sample({ amount: -5 }),
            sample({ amount: 0 }),
            sample({ amount: "abc" }),
            sample({ description: "   " }),
            sample({ date: "not-a-date" }),
            { amount: 10 },
        ]) {
            const res = await user.post(`/api/${kind}/add`, bad);
            expect(res.status, JSON.stringify(bad)).toBe(400);
            expect(res.body.success).toBe(false);
        }

        const sneaky = await user.post(`/api/${kind}/add`, sample({ userId: "507f1f77bcf86cd799439011", amount: 10.005 }));
        expect(sneaky.status).toBe(201);
        expect(sneaky.body.data.userId).toBe(user.id); // cannot write into someone else's account
        expect(sneaky.body.data.amount).toBe(10.01); // rounded to whole paise

        expect((await user.put(`/api/${kind}/update/not-an-id`, { amount: 5 })).status).toBe(400);
        expect((await user.put(`/api/${kind}/update/${sneaky.body.data._id}`, {})).status).toBe(400);
    });

    it("never lets one user read, change or delete another user's records", async () => {
        const alice = await registerUser();
        const bob = await registerUser();

        const res = await alice.post(`/api/${kind}/add`, sample({ description: "Alice private" }));
        const aliceId = res.body.data._id;

        // Bob sees nothing of Alice's
        expect((await bob.get(`/api/${kind}/get`)).body).toHaveLength(0);
        const bobOverview = await bob.get(`/api/${kind}/overview?range=monthly`);
        expect(bobOverview.body.data.numberOfTransactions).toBe(0);

        // Bob cannot update or delete Alice's record, even with its exact id
        expect((await bob.put(`/api/${kind}/update/${aliceId}`, { amount: 1 })).status).toBe(404);
        expect((await bob.del(`/api/${kind}/delete/${aliceId}`)).status).toBe(404);

        // Alice's record is untouched
        const aliceList = await alice.get(`/api/${kind}/get`);
        expect(aliceList.body).toHaveLength(1);
        expect(aliceList.body[0].amount).toBe(1250.5);
    });

    it("computes the overview in exact paise for the selected range", async () => {
        const user = await registerUser();
        await user.post(`/api/${kind}/add`, sample({ amount: 0.1 }));
        await user.post(`/api/${kind}/add`, sample({ amount: 0.2 }));
        const lastYear = new Date();
        lastYear.setFullYear(lastYear.getFullYear() - 1);
        await user.post(`/api/${kind}/add`, sample({ amount: 500, date: lastYear.toISOString() }));

        const res = await user.get(`/api/${kind}/overview?range=monthly`);
        expect(res.status).toBe(200);
        const total = res.body.data[kind === "income" ? "totalIncome" : "totalExpense"];
        expect(total).toBe(0.3);
        expect(res.body.data.numberOfTransactions).toBe(2);

        expect((await user.get(`/api/${kind}/overview?range=decade`)).status).toBe(400);
    });

    it("exports only the requesting user's data as an in-memory spreadsheet", async () => {
        const alice = await registerUser();
        const bob = await registerUser();
        await alice.post(`/api/${kind}/add`, sample({ description: "Alice row" }));
        await bob.post(`/api/${kind}/add`, sample({ description: "Bob row" }));

        const res = await request(app)
            .get(`/api/${kind}/downloadexcel`)
            .set("Authorization", `Bearer ${alice.token}`)
            .buffer(true)
            .parse((r, cb) => {
                const chunks = [];
                r.on("data", (c) => chunks.push(c));
                r.on("end", () => cb(null, Buffer.concat(chunks)));
            });
        expect(res.status).toBe(200);
        expect(res.headers["content-disposition"]).toContain(".xlsx");

        const rows = XLSX.utils.sheet_to_json(XLSX.read(res.body).Sheets[label]);
        expect(rows.map((r) => r.Description)).toEqual(["Alice row"]);
    });
});

describe("dashboard overview", () => {
    it("aggregates the current month for the requesting user only", async () => {
        const user = await registerUser();
        const other = await registerUser();
        await user.post("/api/income/add", sample({ amount: 50000, category: "Salary" }));
        await user.post("/api/expense/add", sample({ amount: 12000.4, category: "Housing" }));
        await user.post("/api/expense/add", sample({ amount: 2999.6, category: "Food" }));
        await other.post("/api/income/add", sample({ amount: 999999 }));

        const res = await user.get("/api/dashboard");
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({
            monthlyIncome: 50000,
            monthlyExpense: 15000,
            savings: 35000,
            savingsRate: 70,
            spendByCategory: { Housing: 12000.4, Food: 2999.6 },
        });
    });
});
