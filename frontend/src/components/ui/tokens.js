// Non-component exports of the design system (kept apart so React fast refresh works).

export const cn = (...classes) => classes.filter(Boolean).join(" ");

export const inputClass =
  "block w-full h-10 rounded-[10px] border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-3 transition-colors hover:border-line-strong focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/20 disabled:opacity-60 aria-[invalid=true]:border-negative";

// ------------------------------------------------------------------ Chart theme

/** Categorical palette: distinct in hue and lightness, readable on light and dark surfaces. */
export const CATEGORY_COLORS = ["#10b981", "#3b6fd4", "#f59e0b", "#8b5cf6", "#0ea5b7", "#e5484d", "#64748b", "#d9468f", "#84cc16", "#a16207"];
export const SERIES = { income: "#10b981", expense: "#e5484d", net: "#3b6fd4", balance: "#3b6fd4" };
export const axisProps = {
  tick: { fontSize: 11, fill: "var(--color-ink-3)" },
  tickLine: false,
  axisLine: false,
};
