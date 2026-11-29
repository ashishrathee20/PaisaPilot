import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CalendarClock, Info, Store, TrendingDown, TrendingUp } from "lucide-react";
import { API_BASE, authHeaders } from "../lib/api";
import { formatINR } from "../lib/format";

const COLORS = { income: "#10b981", expense: "#f43f5e", net: "#6366f1" };
const CATEGORY_COLORS = ["#6366f1", "#f43f5e", "#f59e0b", "#10b981", "#0ea5e9", "#a855f7"];
const errMsg = (e, f) => e?.response?.data?.message || f;

// ₹1.2L / ₹45K style labels for chart axes (Indian lakh/crore units)
const compactINR = (v) => {
  const n = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (n >= 1e7) return `${sign}₹${(n / 1e7).toFixed(1)}Cr`;
  if (n >= 1e5) return `${sign}₹${(n / 1e5).toFixed(1)}L`;
  if (n >= 1e3) return `${sign}₹${(n / 1e3).toFixed(0)}K`;
  return `${sign}₹${n}`;
};
const monthLabel = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
};
const dayLabel = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const tooltipINR = (v) => formatINR(Array.isArray(v) ? v[1] : v);

function Card({ title, icon, children, className = "" }) {
  return (
    <section className={`rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 ${className}`}>
      {title && (
        <h3 className="mb-4 flex items-center gap-2 font-semibold text-gray-900">
          {icon}
          {title}
        </h3>
      )}
      {children}
    </section>
  );
}

function Kpi({ label, value, sub, tone = "text-gray-900" }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-bold ${tone}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-gray-500">{sub}</p>}
    </div>
  );
}

function Forecast() {
  const [horizon, setHorizon] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [showAssumptions, setShowAssumptions] = useState(false);

  useEffect(() => {
    let active = true;
    axios
      .get(`${API_BASE}/analytics/forecast`, { params: { horizon }, headers: authHeaders() })
      .then((res) => active && (setData(res.data.data), setError("")))
      .catch((e) => active && setError(errMsg(e, "Could not load the forecast.")));
    return () => {
      active = false;
    };
  }, [horizon]);

  const series = data ? [{ date: new Date(), expected: data.startBalance, low: data.startBalance, high: data.startBalance }, ...data.series] : [];

  return (
    <Card
      title={
        <span className="flex w-full flex-wrap items-center justify-between gap-2">
          <span>Cash-flow forecast</span>
          <span className="flex rounded-lg bg-gray-100 p-0.5 text-xs font-medium">
            {[30, 60, 90].map((h) => (
              <button
                key={h}
                onClick={() => setHorizon(h)}
                aria-pressed={horizon === h}
                className={`rounded-md px-3 py-1 ${horizon === h ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}
              >
                {h} days
              </button>
            ))}
          </span>
        </span>
      }
      icon={<TrendingUp className="w-5 h-5 text-indigo-500 shrink-0" />}
    >
      {error && <p className="text-sm text-rose-700">{error}</p>}
      {!data && !error && <div className="h-64 animate-pulse rounded-xl bg-gray-100" />}
      {data && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Kpi label="Now (recorded income − expenses)" value={formatINR(data.startBalance)} />
            <Kpi
              label={`Expected in ${horizon} days`}
              value={formatINR(data.endBalance.expected)}
              tone={data.endBalance.expected < data.startBalance ? "text-rose-600" : "text-green-600"}
              sub={data.enoughHistory ? `Likely range ${formatINR(data.endBalance.low)} – ${formatINR(data.endBalance.high)}` : "Recurring items only"}
            />
            <Kpi
              label="Coming up"
              value={`+${formatINR(data.components.recurringIncome)} / −${formatINR(data.components.recurringExpenses)}`}
              sub={data.enoughHistory ? `plus about ${formatINR(data.components.discretionary.expected)} everyday spending` : "from recurring rules"}
            />
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis dataKey="date" tickFormatter={dayLabel} tick={{ fontSize: 11, fill: "#6b7280" }} minTickGap={24} />
                <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: "#6b7280" }} width={56} />
                <Tooltip labelFormatter={dayLabel} formatter={(v, name) => [tooltipINR(v), name]} />
                {data.enoughHistory && (
                  <Area type="monotone" dataKey={(d) => [d.low, d.high]} name="Likely range" fill="#6366f1" fillOpacity={0.15} stroke="none" isAnimationActive={false} />
                )}
                <Line type="monotone" dataKey="expected" name="Expected" stroke="#6366f1" strokeWidth={2} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {!data.enoughHistory && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <Info className="w-4 h-4 shrink-0 mt-0.5" /> Everyday spending isn't projected yet: it needs at least 4 weeks of history with
              spending recorded in most of them. Only recurring items are shown until then.
            </p>
          )}

          {data.upcoming.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-gray-500">
                <CalendarClock className="w-4 h-4" /> Scheduled in this period
              </p>
              <ul className="divide-y divide-gray-100 text-sm">
                {data.upcoming.slice(0, 6).map((u, i) => (
                  <li key={i} className="flex justify-between py-1.5">
                    <span className="text-gray-600">
                      {dayLabel(u.date)} · {u.description}
                    </span>
                    <span className={`font-medium ${u.type === "income" ? "text-green-600" : "text-rose-600"}`}>
                      {u.type === "income" ? "+" : "−"}
                      {formatINR(u.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-1 text-xs text-gray-500">
            {data.backtest && (
              <p>
                Accuracy check: using only older data, the model predicted {formatINR(data.backtest.predicted)} of everyday spending for the last 4
                weeks; you actually spent {formatINR(data.backtest.actual)}
                {data.backtest.errorPercent !== null && <> ({data.backtest.errorPercent}% off)</>}.
              </p>
            )}
            {data.irregularIncomeMonthly > 0 && (
              <p>Not counted: irregular income averaging {formatINR(data.irregularIncomeMonthly)}/month over the last 3 months.</p>
            )}
            <button onClick={() => setShowAssumptions((v) => !v)} className="font-medium text-indigo-600 hover:underline">
              {showAssumptions ? "Hide" : "How is this calculated?"}
            </button>
            {showAssumptions && (
              <ul className="ml-4 list-disc space-y-1">
                {data.assumptions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            )}
            <p>This is an estimate, not a guarantee.</p>
          </div>
        </div>
      )}
    </Card>
  );
}

export default function Insights() {
  const [o, setO] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    axios
      .get(`${API_BASE}/analytics/overview`, { params: { months: 12 }, headers: authHeaders() })
      .then((res) => active && setO(res.data.data))
      .catch((e) => active && setError(errMsg(e, "Could not load insights.")));
    return () => {
      active = false;
    };
  }, []);

  const current = o?.cashFlow.at(-1);
  const change = o?.comparison.changePercent;
  const recurringShare =
    o && o.recurringVsDiscretionary.recurring + o.recurringVsDiscretionary.discretionary > 0
      ? Math.round((o.recurringVsDiscretionary.recurring / (o.recurringVsDiscretionary.recurring + o.recurringVsDiscretionary.discretionary)) * 100)
      : null;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">Insights</h2>
        <p className="text-sm text-gray-500">Trends from your last 12 months, calculated on the server from your transactions, plus a forecast.</p>
      </div>
      {error && <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      {!o && !error && <div className="h-40 animate-pulse rounded-2xl bg-gray-100" aria-busy="true" />}

      {o && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi
              label="Spent this month so far"
              value={formatINR(o.comparison.spentThisMonth)}
              tone="text-gray-900"
              sub={
                change === null ? (
                  "No spending in the same days last month"
                ) : (
                  <span className={change > 0 ? "text-rose-600" : "text-green-600"}>
                    {change > 0 ? <TrendingUp className="inline w-3.5 h-3.5" /> : <TrendingDown className="inline w-3.5 h-3.5" />} {Math.abs(change)}%
                    vs same days last month
                  </span>
                )
              }
            />
            <Kpi
              label="Savings rate this month"
              value={current?.savingsRate === null || current?.savingsRate === undefined ? "—" : `${current.savingsRate}%`}
              sub={current ? `${formatINR(current.income)} in · ${formatINR(current.expense)} out` : ""}
            />
            <Kpi label="Average expense" value={formatINR(o.averageExpense)} sub={`${o.expenseCount} expenses in 12 months`} />
            <Kpi
              label="Recurring share of spending"
              value={recurringShare === null ? "—" : `${recurringShare}%`}
              sub={`${formatINR(o.recurringVsDiscretionary.recurring)} fixed · ${formatINR(o.recurringVsDiscretionary.discretionary)} flexible`}
            />
          </div>

          <Forecast />

          <Card title="Cash flow by month" icon={<TrendingUp className="w-5 h-5 text-green-500" />}>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={o.cashFlow} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fontSize: 11, fill: "#6b7280" }} />
                  <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: "#6b7280" }} width={56} />
                  <Tooltip labelFormatter={monthLabel} formatter={(v, n) => [formatINR(v), n]} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="income" name="Income" fill={COLORS.income} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="expense" name="Expenses" fill={COLORS.expense} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Line type="monotone" dataKey="net" name="Net" stroke={COLORS.net} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Spending by category over time">
              {o.topCategories.length === 0 ? (
                <p className="text-sm text-gray-500">No expenses yet.</p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={o.categoryTrends} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                      <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fontSize: 11, fill: "#6b7280" }} />
                      <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: "#6b7280" }} width={56} />
                      <Tooltip labelFormatter={monthLabel} formatter={(v, n) => [formatINR(v), n]} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      {o.topCategories.map((c, i) => (
                        <Bar key={c} dataKey={c} stackId="cat" fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} isAnimationActive={false} />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card title="Top merchants" icon={<Store className="w-5 h-5 text-violet-500" />}>
              {o.topMerchants.length === 0 ? (
                <p className="text-sm text-gray-500">No expenses yet.</p>
              ) : (
                <ul className="space-y-2.5">
                  {o.topMerchants.map((m) => {
                    const max = o.topMerchants[0].amount || 1;
                    return (
                      <li key={m.name}>
                        <div className="flex justify-between text-sm">
                          <span className="truncate text-gray-700">
                            {m.name} <span className="text-gray-400">· {m.count}×</span>
                          </span>
                          <span className="font-medium text-gray-900">{formatINR(m.amount)}</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
                          <div className="h-full rounded-full bg-violet-500" style={{ width: `${(m.amount / max) * 100}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          <Card title="Spending by day of the week">
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={o.byWeekday} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#6b7280" }} />
                  <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: "#6b7280" }} width={56} />
                  <Tooltip formatter={(v) => [formatINR(v), "Spent"]} />
                  <Bar dataKey="amount" fill="#6366f1" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {o.comparison.yearOverYearPercent !== null && (
              <p className="mt-3 text-xs text-gray-500">
                This month vs the same month last year: {o.comparison.yearOverYearPercent > 0 ? "+" : ""}
                {o.comparison.yearOverYearPercent}%.
              </p>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
