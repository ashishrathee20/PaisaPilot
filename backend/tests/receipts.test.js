import { afterEach, describe, expect, it } from "vitest";
import request from "supertest";
import { app, registerUser } from "./helpers.js";
import { setAIProviderForTests } from "../services/ai/index.js";
import { normalizeExtraction, sniffImageType } from "../services/receiptService.js";

const now = new Date(2026, 10, 29, 10);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

describe("normalizeExtraction", () => {
    it("accepts a clean extraction and reconciles it in paise", () => {
        const r = normalizeExtraction(
            JSON.stringify({
                merchant: "Chai Point",
                date: "2026-11-27",
                currency: "INR",
                subtotal: 380.95,
                tax: 19.05,
                total: 400,
                items: [{ name: "Masala chai", amount: 180.5 }, { name: "Samosa", amount: 200.45 }],
                category: "Food",
            }),
            now,
        );
        expect(r).toMatchObject({ merchant: "Chai Point", total: 400, subtotal: 380.95, tax: 19.05, category: "Food", warnings: [] });
        expect(ymd(r.date)).toBe("2026-11-27");
    });

    it("handles code fences, string amounts and rupee symbols", () => {
        const r = normalizeExtraction('```json\n{"merchant":"DMart","date":"2026-11-20","total":"₹1,249.50","items":[],"category":null}\n```', now);
        expect(r.total).toBe(1249.5);
        expect(r.category).toBe("Other");
    });

    it("turns doubtful data into warnings instead of trusting it", () => {
        const r = normalizeExtraction(
            JSON.stringify({ merchant: "Swiggy", date: "2027-05-01", currency: "USD", subtotal: 100, tax: 5, total: 150, items: [{ name: "A", amount: 60 }], category: "Nonsense" }),
            now,
        );
        expect(r.category).toBe("Food"); // invalid model category replaced by the rule-based guess
        expect(ymd(r.date)).toBe("2026-11-29"); // future date replaced with today
        const all = r.warnings.join(" | ");
        expect(all).toMatch(/future/);
        expect(all).toMatch(/USD/);
        expect(all).toMatch(/don't match|doesn't match/);
    });

    it("warns when the total is missing and rejects non-receipts and garbage", () => {
        expect(normalizeExtraction(JSON.stringify({ merchant: "X", total: null }), now).warnings[0]).toMatch(/total/);
        expect(() => normalizeExtraction(JSON.stringify({ notReceipt: true }), now)).toThrow(/doesn't look like a receipt/);
        expect(() => normalizeExtraction("I can't read that, sorry", now)).toThrow(/Couldn't read/);
    });

    it("identifies image types from their bytes", () => {
        expect(sniffImageType(JPEG)).toBe("image/jpeg");
        expect(sniffImageType(PNG)).toBe("image/png");
        expect(sniffImageType(Buffer.from("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
        expect(sniffImageType(Buffer.from("<svg onload=alert(1)>"))).toBe(null);
    });
});

describe("receipt scanning API", () => {
    afterEach(() => setAIProviderForTests(undefined));

    const fakeProvider = (text) => {
        const calls = [];
        return {
            calls,
            provider: {
                name: "fake",
                async chat() {
                    return { text: "", refused: false };
                },
                async extractJson(args) {
                    calls.push(args);
                    return { text, refused: false };
                },
            },
        };
    };

    it("returns extracted fields for review without creating an expense", async () => {
        const user = await registerUser();
        const fake = fakeProvider(JSON.stringify({ merchant: "Zomato", date: "2026-11-25", total: 640, items: [], category: "Food" }));
        setAIProviderForTests(fake.provider);

        const res = await request(app).post("/api/receipts/scan").set("Authorization", `Bearer ${user.token}`).attach("image", JPEG, { filename: "r.jpg", contentType: "image/jpeg" });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ merchant: "Zomato", total: 640, category: "Food" });
        expect(fake.calls[0].image.mimeType).toBe("image/jpeg"); // from the bytes, not the client
        expect((await user.get("/api/expense/get")).body).toHaveLength(0); // nothing saved
    });

    it("rejects non-images even when they claim to be images", async () => {
        const user = await registerUser();
        setAIProviderForTests(fakeProvider("{}").provider);
        const res = await request(app)
            .post("/api/receipts/scan")
            .set("Authorization", `Bearer ${user.token}`)
            .attach("image", Buffer.from("<html>not an image</html>"), { filename: "r.jpg", contentType: "image/jpeg" });
        expect(res.status).toBe(400);
    });

    it("explains when AI isn't configured, and requires login", async () => {
        const user = await registerUser();
        const res = await request(app).post("/api/receipts/scan").set("Authorization", `Bearer ${user.token}`).attach("image", PNG, "r.png");
        expect(res.status).toBe(503);
        expect(res.body.message).toMatch(/manually/);
        expect((await request(app).post("/api/receipts/scan").attach("image", PNG, "r.png")).status).toBe(401);
    });
});
