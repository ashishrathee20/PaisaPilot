// Indian Rupee formatting with Indian digit grouping (₹1,23,456.50).
const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

export const formatINR = (value) => inr.format(Number(value || 0));
