import { describe, expect, it } from "vitest";
import { parseAmount, parseDate, suggestMapping } from "../../services/importService.js";
import { categorize, normalizeDescription } from "../../utils/categorize.js";

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

describe("parseDate", () => {
    it("reads common Indian bank formats", () => {
        expect(ymd(parseDate("05/11/2026"))).toBe("2026-11-05");
        expect(ymd(parseDate("05-11-26"))).toBe("2026-11-05");
        expect(ymd(parseDate("2026-11-05"))).toBe("2026-11-05");
        expect(ymd(parseDate("05 Nov 2026"))).toBe("2026-11-05");
        expect(ymd(parseDate("5-Nov-26"))).toBe("2026-11-05");
        expect(ymd(parseDate("Nov 5, 2026"))).toBe("2026-11-05");
        expect(ymd(parseDate("11/05/2026", "MDY"))).toBe("2026-11-05");
    });

    it("rejects impossible or unreadable dates", () => {
        expect(parseDate("31/02/2026")).toBe(undefined);
        expect(parseDate("tomorrow")).toBe(undefined);
        expect(parseDate("01/01/2999")).toBe(undefined); // far future
        expect(parseDate("")).toBe(null);
    });
});

describe("parseAmount", () => {
    it("handles rupee symbols, Indian grouping and Dr/Cr suffixes", () => {
        expect(parseAmount("₹1,23,456.50")).toEqual({ paise: 12345650, sign: 1 });
        expect(parseAmount("1,234.00 Dr")).toEqual({ paise: 123400, sign: -1 });
        expect(parseAmount("500.00 Cr")).toEqual({ paise: 50000, sign: 1 });
        expect(parseAmount("-250")).toEqual({ paise: 25000, sign: -1 });
        expect(parseAmount("(99.99)")).toEqual({ paise: 9999, sign: -1 });
        expect(parseAmount("Rs. 75")).toEqual({ paise: 7500, sign: 1 });
    });

    it("distinguishes empty from invalid", () => {
        expect(parseAmount("")).toBe(null);
        expect(parseAmount("abc")).toBe(undefined);
    });
});

describe("descriptions and categories", () => {
    it("extracts the merchant from UPI and NEFT narrations", () => {
        expect(normalizeDescription("UPI/412345678901/SWIGGY/swiggy@icici/Payment")).toBe("SWIGGY");
        expect(normalizeDescription("UPI-DR-412345678901-Zomato Ltd-zomato@hdfc")).toBe("Zomato Ltd");
        expect(normalizeDescription("NEFT-HDFC0001234-ACME CORP-SALARY NOV")).toBe("ACME CORP SALARY NOV");
    });

    it("categorises well-known Indian merchants", () => {
        expect(categorize("SWIGGY", "expense")).toBe("Food");
        expect(categorize("Uber India trip", "expense")).toBe("Transport");
        expect(categorize("AMAZON PAY", "expense")).toBe("Shopping");
        expect(categorize("NETFLIX.COM", "expense")).toBe("Entertainment");
        expect(categorize("BESCOM electricity bill", "expense")).toBe("Utilities");
        expect(categorize("ACME CORP SALARY NOV", "income")).toBe("Salary");
        expect(categorize("Random shop", "expense")).toBe("Other");
    });

    it("suggests a mapping from typical headers", () => {
        expect(suggestMapping(["Txn Date", "Narration", "Withdrawal Amt", "Deposit Amt", "Balance"])).toMatchObject({
            date: "Txn Date",
            description: "Narration",
            debit: "Withdrawal Amt",
            credit: "Deposit Amt",
            amount: null,
        });
        expect(suggestMapping(["Date", "Description", "Amount", "Type"])).toMatchObject({ amount: "Amount", type: "Type", debit: null });
    });
});
