import React, { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, CalendarRange, Hash, Plus, Tag, TrendingDown, TrendingUp } from "lucide-react";
import { axisProps, Button, Card, CardHeader, ChartTooltip, EmptyState, PageHeader, SERIES, StatCard, cn } from "../ui";
import TransactionsTable from "./TransactionsTable";
import { useTransactionFilters } from "./useTransactionFilters";
import { useTransactionForm } from "./form-context";
import { useFinance } from "../../context/finance-context";
import { cashFlowSeries, categoryBreakdown, daysBetween, defaultGranularity, fromPaise, inRange, percentChange, resolveRange, sumAmounts, toPaise } from "../../lib/finance";
import { compactINR, formatINR, formatINRWhole, formatPercent } from "../../lib/format";

const COPY = {
  income: {
    title: "Income",
    description: "Everything you've earned: salary, freelance work, returns and more.",
    add: "Add income",
    totalLabel: "Total income",
    color: SERIES.income,
    goodWhen: "up",
    bar: "bg-[#10b981]",
  },
  expense: {
    title: "Expenses",
    description: "Where your money goes, by category and over time.",
    add: "Add expense",
    totalLabel: "Total spent",
    color: SERIES.expense,
    goodWhen: "down",
    bar: "bg-[#e5484d]",
  },
};

/** Shared Income / Expenses page: summary, category split, trend and the full transaction table. */
export default function TypeOverview({ type }) {
  const copy = COPY[type];
  const { transactions, status } = useFinance();
  const { openForm } = useTransactionForm();
  const f = useTransactionFilters({ lockedType: type, defaultRange: "12m" });
  const { filtered, range, filters, setFilter } = f;
  const loading = status === "loading";

  // Span used for chart buckets and averages: the selected range, or first..last transaction for "All time"
  const span = useMemo(() => {
    if (range) return range;
    if (!filtered.length) return resolveRange("month");
    const dates = filtered.map((t) => new Date(t.date).getTime());
    return { start: new Date(Math.min(...dates)), end: new Date(Math.max(...dates)), label: "All time" };
  }, [range, filtered]);

  const total = useMemo(() => sumAmounts(filtered), [filtered]);
  const months = Math.max(1, Math.round(daysBetween(span.start, span.end) / 30.44));
  const breakdown = useMemo(() => categoryBreakdown(filtered), [filtered]);
  const top = breakdown[0];
  const largest = useMemo(() => filtered.reduce((m, t) => (!m || t.amount > m.amount ? t : m), null), [filtered]);

  // Previous period: same type, category and account filters, equivalent earlier dates
  const prevTotal = useMemo(() => {
    if (!range?.prev) return null;
    return sumAmounts(
      transactions.filter((t) => t.type === type && inRange(t, range.prev) && (!filters.category || t.category === filters.category)),
    );
  }, [transactions, type, range, filters.category]);

  const granularity = defaultGranularity(span);
  const trend = useMemo(() => cashFlowSeries(filtered, span, granularity), [filtered, span, granularity]);

  return (
    <>
      <PageHeader
        title={copy.title}
        description={copy.description}
        actions={
          <Button icon={Plus} onClick={() => openForm({ type, lockType: true })}>
            {copy.add}
          </Button>
        }
      />

      <section aria-label="Summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={copy.totalLabel}
          value={formatINR(total)}
          icon={type === "income" ? TrendingUp : TrendingDown}
          tone={type === "income" ? "positive" : "negative"}
          loading={loading}
          delta={prevTotal === null ? undefined : percentChange(total, prevTotal)}
          deltaGoodWhen={copy.goodWhen}
          compareCaption="vs previous period"
          caption={span.label}
        />
        <StatCard label="Monthly average" value={formatINR(fromPaise(Math.round(toPaise(total) / months)))} icon={CalendarRange} loading={loading} caption={`Over ${months} month${months === 1 ? "" : "s"}`} />
        <StatCard label="Transactions" value={filtered.length.toLocaleString("en-IN")} icon={Hash} loading={loading} caption={largest ? `Largest ${formatINRWhole(largest.amount)}` : "None in this view"} />
        <StatCard label="Top category" value={top ? top.category : "—"} icon={Tag} loading={loading} caption={top ? `${formatINRWhole(top.amount)} · ${formatPercent(top.percent)} of total` : "No data yet"} />
      </section>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-5">
        <Card className="flex flex-col lg:col-span-3" aria-labelledby="trend-title">
          <CardHeader id="trend-title" title={`${copy.title} over time`} subtitle={`${span.label} · by ${granularity === "daily" ? "day" : granularity === "weekly" ? "week" : "month"}`} />
          <div className="h-[260px] px-2 pb-4 pt-4 lg:h-auto lg:min-h-[260px] lg:flex-1">
            {!filtered.length ? (
              <EmptyState compact icon={BarChart3} title="Nothing to chart yet" description="Transactions matching your filters will appear here." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="label" {...axisProps} minTickGap={16} />
                  <YAxis {...axisProps} tickFormatter={compactINR} width={52} />
                  <Tooltip cursor={{ fill: "var(--color-surface-2)" }} content={<ChartTooltip />} />
                  <Bar dataKey={type} name={copy.title} fill={copy.color} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-2" aria-labelledby="cat-title">
          <CardHeader id="cat-title" title="By category" subtitle="Select a category to filter the list" />
          <div className="px-5 pb-5 pt-4">
            {!breakdown.length ? (
              <EmptyState compact icon={Tag} title="No categories yet" />
            ) : (
              <ul className="space-y-3">
                {breakdown.slice(0, 7).map((c) => {
                  const active = filters.category === c.category;
                  return (
                    <li key={c.category}>
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => setFilter({ category: active ? "" : c.category })}
                        className={cn("w-full rounded-lg p-1.5 text-left transition-colors hover:bg-surface-2", active && "bg-surface-2 ring-1 ring-line-strong")}
                      >
                        <span className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                          <span className="truncate font-medium text-ink">{c.category}</span>
                          <span className="shrink-0 tabular">
                            <span className="font-semibold text-ink">{formatINRWhole(c.amount)}</span>
                            <span className="ml-1.5 text-xs text-ink-3">{formatPercent(c.percent)}</span>
                          </span>
                        </span>
                        <span className="block h-1.5 overflow-hidden rounded-full bg-surface-3">
                          <span className={cn("block h-full rounded-full", copy.bar)} style={{ width: `${Math.max(2, (c.amount / breakdown[0].amount) * 100)}%` }} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <div className="mt-5">
        <TransactionsTable f={f} lockedType={type} exportLabel={type === "income" ? "income" : "expenses"} />
      </div>
    </>
  );
}
