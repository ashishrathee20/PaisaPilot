// Pure, framework-free finance helpers used by every page.
// Money is summed in integer paise (never floats) and converted back to rupees once,
// so ₹0.10 + ₹0.20 is exactly ₹0.30 and totals match the server's.

export const toPaise = (rupees) => Math.round(Number(Number(rupees || 0).toFixed(4)) * 100);
export const fromPaise = (paise) => paise / 100;
export const sumAmounts = (items) => fromPaise(items.reduce((acc, t) => acc + toPaise(t.amount), 0));

/** Percentage change, or null when there's nothing to compare against (never a fake "100%"). */
export const percentChange = (current, previous) =>
  previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null;

/** Savings rate in % of income, or null when there was no income. */
export const savingsRate = (income, expenses) =>
  income > 0 ? Math.round(((income - expenses) / income) * 1000) / 10 : null;

// ---------------------------------------------------------------- dates

const DAY = 24 * 60 * 60 * 1000;
export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
export const daysBetween = (start, end) => Math.round((startOfDay(end) - startOfDay(start)) / DAY) + 1;

/** Date-range presets shared by the dashboard, transaction filters and income/expense pages. */
export const RANGE_PRESETS = [
  { id: "month", label: "This month" },
  { id: "last30", label: "Last 30 days" },
  { id: "3m", label: "Last 3 months" },
  { id: "6m", label: "Last 6 months" },
  { id: "year", label: "This year" },
  { id: "12m", label: "Last 12 months" },
  { id: "all", label: "All time" },
];

/**
 * Resolves a preset to { start, end, label, prev }. `prev` is the equivalent earlier period
 * used for comparisons: for "This month" (1–29 Nov) it's the same days of last month (1–29 Oct),
 * so a partial month is never compared with a full one.
 */
export function resolveRange(id, now = new Date(), earliest = null) {
  const end = endOfDay(now);
  const today = startOfDay(now);
  const label = RANGE_PRESETS.find((p) => p.id === id)?.label ?? "Custom";
  const monthsBack = (n) => new Date(now.getFullYear(), now.getMonth() - n + 1, 1);
  let start;
  let prev = null;
  switch (id) {
    case "last30":
      start = addDays(today, -29);
      prev = { start: addDays(start, -30), end: endOfDay(addDays(start, -1)) };
      break;
    case "3m":
    case "6m":
    case "12m": {
      const n = { "3m": 3, "6m": 6, "12m": 12 }[id];
      start = monthsBack(n);
      prev = { start: new Date(start.getFullYear(), start.getMonth() - n, 1), end: endOfDay(addDays(start, -1)) };
      break;
    }
    case "year":
      start = new Date(now.getFullYear(), 0, 1);
      // Year to date vs the same days of last year
      prev = { start: new Date(now.getFullYear() - 1, 0, 1), end: endOfDay(new Date(now.getFullYear() - 1, now.getMonth(), now.getDate())) };
      break;
    case "all":
      start = earliest ? startOfDay(earliest) : new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case "month":
    default: {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastDayPrev = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
      prev = { start: prevStart, end: endOfDay(new Date(prevStart.getFullYear(), prevStart.getMonth(), Math.min(now.getDate(), lastDayPrev))) };
    }
  }
  return { id, label, start, end, prev };
}

/** Custom from/to dates (YYYY-MM-DD) to a range, with an equal-length previous period. */
export function customRange(from, to) {
  const start = startOfDay(new Date(`${from}T00:00:00`));
  const end = endOfDay(new Date(`${to}T00:00:00`));
  const len = daysBetween(start, end);
  return { id: "custom", label: "Custom", start, end, prev: { start: addDays(start, -len), end: endOfDay(addDays(start, -1)) } };
}

export const inRange = (t, range) => {
  if (!range) return true;
  const d = new Date(t.date);
  return d >= range.start && d <= range.end;
};

// ---------------------------------------------------------------- summaries

/** Income, expenses, net and savings rate for a list of transactions. */
export function summarize(list) {
  let inc = 0;
  let exp = 0;
  let incCount = 0;
  let expCount = 0;
  for (const t of list) {
    if (t.type === "income") { inc += toPaise(t.amount); incCount++; }
    else { exp += toPaise(t.amount); expCount++; }
  }
  const income = fromPaise(inc);
  const expenses = fromPaise(exp);
  return { income, expenses, net: fromPaise(inc - exp), savingsRate: savingsRate(income, expenses), incomeCount: incCount, expenseCount: expCount, count: list.length };
}

/** Totals per category, largest first, with each category's share of the total. */
export function categoryBreakdown(list) {
  const map = new Map();
  for (const t of list) map.set(t.category, (map.get(t.category) ?? 0) + toPaise(t.amount));
  const total = [...map.values()].reduce((a, b) => a + b, 0);
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([category, paise]) => ({ category, amount: fromPaise(paise), percent: total ? Math.round((paise / total) * 1000) / 10 : 0 }));
}

/** Which bucket sizes make sense for a range (daily bars over a year would be unreadable). */
export function granularitiesFor(range) {
  const days = daysBetween(range.start, range.end);
  return {
    daily: days <= 62,
    weekly: days >= 14 && days <= 400,
    monthly: days >= 45,
  };
}
export function defaultGranularity(range) {
  const days = daysBetween(range.start, range.end);
  return days <= 45 ? "daily" : days <= 120 ? "weekly" : "monthly";
}

/**
 * Income and expense per day / week (starting Monday) / month across the whole range.
 * Every bucket is present, including empty ones, so the chart's time axis is honest.
 */
export function cashFlowSeries(list, range, granularity) {
  const buckets = [];
  const index = new Map();
  const push = (key, start, label) => {
    index.set(key, buckets.length);
    buckets.push({ key, start, label, income: 0, expense: 0 });
  };
  const keyOf = (d) => {
    if (granularity === "monthly") return monthKey(d);
    if (granularity === "weekly") {
      const day = startOfDay(d);
      return dayKey(addDays(day, -((day.getDay() + 6) % 7)));
    }
    return dayKey(d);
  };

  if (granularity === "monthly") {
    for (let d = new Date(range.start.getFullYear(), range.start.getMonth(), 1); d <= range.end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      push(monthKey(d), d, d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }));
    }
  } else if (granularity === "weekly") {
    const first = startOfDay(range.start);
    for (let d = addDays(first, -((first.getDay() + 6) % 7)); d <= range.end; d = addDays(d, 7)) {
      push(dayKey(d), d, d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }));
    }
  } else {
    for (let d = startOfDay(range.start); d <= range.end; d = addDays(d, 1)) {
      push(dayKey(d), d, d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }));
    }
  }

  const paise = buckets.map(() => ({ income: 0, expense: 0 }));
  for (const t of list) {
    const i = index.get(keyOf(new Date(t.date)));
    if (i === undefined) continue;
    paise[i][t.type === "income" ? "income" : "expense"] += toPaise(t.amount);
  }
  return buckets.map((b, i) => ({
    ...b,
    income: fromPaise(paise[i].income),
    expense: fromPaise(paise[i].expense),
    net: fromPaise(paise[i].income - paise[i].expense),
  }));
}

/** Daily totals of one type across a range, for small sparklines. */
export function dailyTotals(list, range, type) {
  return cashFlowSeries(list.filter((t) => t.type === type), range, "daily").map((b) => (type === "income" ? b.income : b.expense));
}

/**
 * Running balance at the end of each day in the range, starting from `openingBalance`
 * (the balance before the range began). Used for the total-balance sparkline.
 */
export function runningBalance(list, range, openingBalance) {
  let bal = toPaise(openingBalance);
  return cashFlowSeries(list, range, "daily").map((b) => {
    bal += toPaise(b.income) - toPaise(b.expense);
    return fromPaise(bal);
  });
}

// ---------------------------------------------------------------- CSV

/** CSV cell, quoted, with spreadsheet formula injection neutralised (=, +, -, @ prefixes). */
export function csvCell(value) {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCSV(rows, columns) {
  const head = columns.map((c) => csvCell(c.label)).join(",");
  const body = rows.map((r) => columns.map((c) => csvCell(c.value(r))).join(","));
  return [head, ...body].join("\r\n");
}
