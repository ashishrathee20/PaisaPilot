import { z } from "zod";
import { AppError, badRequest } from "../lib/errors.js";
import { categorize } from "../utils/categorize.js";
import { fromPaise, toPaise } from "../utils/money.js";

export const CATEGORIES = ["Food", "Housing", "Transport", "Shopping", "Entertainment", "Utilities", "Healthcare", "Other"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Identify the image type from its first bytes, never from the filename or client-sent type. */
export function sniffImageType(buf) {
    if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
    if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
    if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
    return null;
}

export const RECEIPT_PROMPT = `You are reading a photo of a shopping or restaurant receipt.
Return a JSON object with exactly these keys:
{"merchant": string|null, "date": "YYYY-MM-DD"|null, "currency": string|null, "subtotal": number|null, "tax": number|null, "total": number|null,
 "items": [{"name": string, "amount": number}], "category": one of ${JSON.stringify(CATEGORIES)} or null}
Rules: use null for anything you cannot read clearly; amounts are plain numbers without currency symbols or commas;
"total" is the final amount paid; list at most 30 items; do not guess or invent values.
If the image is not a receipt or bill, return {"notReceipt": true}.`;

const num = z.preprocess((v) => {
    if (v === null || v === undefined || v === "") return null;
    const n = typeof v === "string" ? Number(v.replace(/[₹,\s]|rs\.?|inr/gi, "")) : Number(v);
    return Number.isFinite(n) ? n : null;
}, z.number().nullable());

const rawSchema = z.object({
    notReceipt: z.boolean().optional(),
    merchant: z.string().trim().max(200).nullable().optional(),
    date: z.string().trim().max(40).nullable().optional(),
    currency: z.string().trim().max(10).nullable().optional(),
    subtotal: num.optional(),
    tax: num.optional(),
    total: num.optional(),
    items: z
        .array(z.object({ name: z.string().trim().max(120).catch("Item"), amount: num }))
        .max(100)
        .catch([])
        .optional(),
    category: z.string().trim().max(50).nullable().optional(),
});

function parseModelJson(text) {
    const cleaned = String(text ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    try {
        return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
        return null;
    }
}

function parseIsoDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? "");
    if (!m) return null;
    const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
    const date = new Date(y, mo, d, 12);
    return date.getFullYear() === y && date.getMonth() === mo && date.getDate() === d ? date : null;
}

/**
 * Validates what the model returned and cross-checks it. The model is never trusted
 * blindly: amounts are re-parsed, totals are reconciled in paise, and anything doubtful
 * becomes a warning the user sees before saving. Nothing is saved here.
 */
export function normalizeExtraction(text, now = new Date()) {
    const parsed = rawSchema.safeParse(parseModelJson(text));
    if (!parsed.success) throw new AppError(422, "Couldn't read this receipt. Try a sharper, well-lit photo, or enter it manually.");
    const r = parsed.data;
    if (r.notReceipt) throw new AppError(422, "This doesn't look like a receipt or bill.");

    const warnings = [];
    const positive = (v) => (v !== null && v !== undefined && v > 0 ? fromPaise(toPaise(v)) : null);
    const total = positive(r.total);
    const subtotal = positive(r.subtotal);
    const tax = r.tax !== null && r.tax !== undefined && r.tax >= 0 ? fromPaise(toPaise(r.tax)) : null;
    const items = (r.items ?? []).filter((i) => i.amount !== null && i.amount > 0).slice(0, 30).map((i) => ({ name: i.name, amount: fromPaise(toPaise(i.amount)) }));

    if (total === null) warnings.push("Couldn't read the total. Enter the amount you paid.");

    let date = parseIsoDate(r.date);
    if (r.date && !date) warnings.push(`Couldn't understand the date "${r.date}". Using today; please check it.`);
    if (date && date > new Date(now.getTime() + 24 * 60 * 60 * 1000)) {
        warnings.push("The date on the receipt is in the future. Using today; please check it.");
        date = null;
    }
    if (!r.date) warnings.push("No date found on the receipt. Using today.");

    const itemsPaise = items.reduce((a, i) => a + toPaise(i.amount), 0);
    const base = subtotal ?? total;
    if (items.length && base !== null && Math.abs(itemsPaise - toPaise(base)) > 100) {
        warnings.push(`Item amounts add up to ${fromPaise(itemsPaise)}, which doesn't match the ${subtotal !== null ? "subtotal" : "total"} of ${base}.`);
    }
    if (subtotal !== null && tax !== null && total !== null && Math.abs(toPaise(subtotal) + toPaise(tax) - toPaise(total)) > 100) {
        warnings.push(`Subtotal + tax (${fromPaise(toPaise(subtotal) + toPaise(tax))}) doesn't match the total (${total}).`);
    }
    const currency = r.currency ? r.currency.toUpperCase().replace("₹", "INR").replace(/^RS\.?$/, "INR") : null;
    if (currency && currency !== "INR") warnings.push(`The receipt seems to be in ${currency}. PaisaPilot records rupees and doesn't convert currencies.`);

    const merchant = r.merchant || null;
    const category = CATEGORIES.includes(r.category) ? r.category : categorize(merchant ?? "", "expense");

    return {
        merchant,
        date: date ?? new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12),
        total,
        subtotal,
        tax,
        currency: currency ?? "INR",
        items,
        category,
        warnings,
    };
}

export async function scanReceipt(provider, buffer) {
    const mimeType = sniffImageType(buffer);
    if (!mimeType) throw badRequest("Upload a JPEG, PNG or WebP photo of the receipt. (HEIC photos: export as JPEG first.)");
    const result = await provider.extractJson({ prompt: RECEIPT_PROMPT, image: { mimeType, data: buffer.toString("base64") } });
    if (result.refused) throw new AppError(422, "The AI service declined to read this image.");
    return normalizeExtraction(result.text);
}
