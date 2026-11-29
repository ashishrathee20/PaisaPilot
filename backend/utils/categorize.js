// Deterministic categorisation for imported bank/UPI descriptions.
// Rules are checked in order; the first keyword match wins. Unknown merchants fall back
// to "Other", which the user can edit later. (An optional ML/LLM classifier is on the roadmap.)

const EXPENSE_RULES = [
    ["Food", ["swiggy", "zomato", "blinkit", "zepto", "bigbasket", "dominos", "domino's", "mcdonald", "kfc", "starbucks", "cafe", "restaurant", "dunzo", "instamart", "eatsure"]],
    ["Transport", ["uber", "ola ", "olacabs", "rapido", "irctc", "metro", "fastag", "petrol", "fuel", "hpcl", "bpcl", "iocl", "indian oil", "redbus", "indigo", "air india", "vistara"]],
    ["Shopping", ["amazon", "flipkart", "myntra", "ajio", "nykaa", "meesho", "tata cliq", "decathlon", "croma", "reliance digital"]],
    ["Entertainment", ["netflix", "spotify", "hotstar", "prime video", "youtube premium", "bookmyshow", "pvr", "inox", "sonyliv", "zee5", "jiocinema"]],
    ["Utilities", ["electricity", "bescom", "tata power", "adani electricity", "water bill", "gas bill", "jio", "airtel", "vodafone", " vi ", "bsnl", "act fibernet", "broadband", "recharge", "dth"]],
    ["Housing", ["rent", "maintenance", "society", "nobroker", "housing.com"]],
    ["Healthcare", ["pharmacy", "apollo", "medplus", "1mg", "pharmeasy", "netmeds", "hospital", "clinic", "diagnostic", "practo", "gym", "cult.fit", "cultfit"]],
];

const INCOME_RULES = [
    ["Salary", ["salary", "sal cr", "payroll"]],
    ["Investment", ["dividend", "interest", "int.pd", "int pd", "mutual fund", "redemption"]],
    ["Bonus", ["bonus", "incentive"]],
    ["Freelance", ["freelance", "upwork", "fiverr", "invoice", "consulting"]],
];

/**
 * Turns noisy bank narrations into something readable.
 * "UPI/412345678901/SWIGGY/swiggy@icici/Payment" -> "SWIGGY"
 * "NEFT-HDFC0001234-ACME CORP-SALARY NOV" -> "ACME CORP SALARY NOV"
 */
export function normalizeDescription(raw) {
    let s = String(raw ?? "").replace(/\s+/g, " ").trim();
    const upi = s.match(/^UPI[/-](?:[A-Z]{2,4}[/-])?\d{6,}[/-]([^/@-]+)/i);
    if (upi) return upi[1].trim();
    s = s.replace(/^(NEFT|IMPS|RTGS|ACH|NACH|POS|ATM)[/-]?/i, "").replace(/[A-Z]{4}0[A-Z0-9]{6}/g, "");
    s = s.replace(/[/-]+/g, " ").replace(/\b\d{9,}\b/g, "").replace(/\s+/g, " ").trim();
    return s.slice(0, 200) || "Imported transaction";
}

export function categorize(description, type) {
    const text = ` ${String(description ?? "").toLowerCase()} `;
    const rules = type === "income" ? INCOME_RULES : EXPENSE_RULES;
    for (const [category, keywords] of rules) {
        if (keywords.some((k) => text.includes(k))) return category;
    }
    return "Other";
}
