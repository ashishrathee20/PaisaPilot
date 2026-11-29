// Indian Rupee formatting with Indian digit grouping (₹1,23,456.50).
const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

export const formatINR = (value) => inr.format(Number(value || 0));

// YYYY-MM-DD in the user's local timezone, for <input type="date">.
// (toISOString() would use UTC and show yesterday's date in India between 00:00 and 05:30.)
export const localISODate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
