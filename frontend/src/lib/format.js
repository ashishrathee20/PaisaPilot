// Indian Rupee formatting with Indian digit grouping (₹1,23,456.50).
const inrWhole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Whole rupees print without decimals (₹500); anything with paise always shows two digits (₹199.60).
export const formatINR = (value) => {
  const n = Math.round(Number(value || 0) * 100) / 100;
  return Number.isInteger(n) ? inrWhole.format(n) : inr.format(n);
};
export const formatINRWhole = (value) => inrWhole.format(Math.round(Number(value || 0)));

/** Signed amount for transactions: "+₹500" / "−₹500" (true minus sign). */
export const formatSigned = (value, type) => `${type === "income" ? "+" : "−"}${formatINR(Math.abs(value))}`;

/** ₹1.2L / ₹45K / ₹3.4Cr labels for chart axes, using Indian units. */
export const compactINR = (v) => {
  const n = Math.abs(Number(v) || 0);
  const sign = v < 0 ? "−" : "";
  if (n >= 1e7) return `${sign}₹${(n / 1e7).toFixed(n >= 1e8 ? 0 : 1)}Cr`;
  if (n >= 1e5) return `${sign}₹${(n / 1e5).toFixed(n >= 1e6 ? 0 : 1)}L`;
  if (n >= 1e3) return `${sign}₹${(n / 1e3).toFixed(0)}K`;
  return `${sign}₹${Math.round(n)}`;
};

export const formatDate = (d, opts = { day: "numeric", month: "short", year: "numeric" }) =>
  new Date(d).toLocaleDateString("en-IN", opts);
export const formatShortDate = (d) => formatDate(d, { day: "numeric", month: "short" });

export const formatPercent = (v, digits = 1) =>
  v === null || v === undefined || Number.isNaN(v) ? "—" : `${Number(v).toFixed(Number.isInteger(v) ? 0 : digits)}%`;

// YYYY-MM-DD in the user's local timezone, for <input type="date">.
// (toISOString() would use UTC and show yesterday's date in India between 00:00 and 05:30.)
export const localISODate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** A picked calendar date (YYYY-MM-DD) as an ISO timestamp at local noon, so no timezone shifts it to another day. */
export const dateInputToISO = (value) => new Date(`${value}T12:00:00`).toISOString();

export const errorMessage = (err, fallback) => err?.response?.data?.message || fallback;
