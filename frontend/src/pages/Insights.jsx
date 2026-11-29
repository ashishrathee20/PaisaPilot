import React, { useMemo, useState } from "react";
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { CalendarClock, Info, Lightbulb, Receipt, Store, TrendingUp, Gauge, Repeat, CalendarDays } from "lucide-react";
import { axisProps, Badge, Card, CardHeader, CATEGORY_COLORS, ChartTooltip, EmptyState, ErrorState, PageHeader, Segmented, SERIES, Skeleton, StatCard, cn } from "../components/ui";
import { CategoryAvatar, Amount } from "../components/transactions/parts";
import { useFinance } from "../context/finance-context";
import { useApi } from "../lib/useApi";
import { categoryBreakdown, daysBetween, fromPaise, percentChange, resolveRange, inRange, summarize, sumAmounts, toPaise } from "../lib/finance";
import { compactINR, formatDate, formatINR, formatINRWhole, formatPercent, formatShortDate } from "../lib/format";

const monthLabel = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
};
const longMonth = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
};

// ------------------------------------------------------------------ Forecast (server: /analytics/forecast)

function Forecast() {
  const [horizon, setHorizon] = useState(30);
  const [showAssumptions, setShowAssumptions] = useState(false);
  const { data, error, loading, reload } = useApi("/analytics/forecast", (b) => b.data, { params: { horizon } });
  const series = data ? [{ date: new Date().toISOString(), expected: data.startBalance, low: data.startBalance, high: data.startBalance }, ...data.series] : [];
  const falling = data && data.endBalance.expected < data.startBalance;

  return (
    <Card aria-labelledby="fc-title">
      <CardHeader
        id="fc-title"
        icon={TrendingUp}
        title="Cash-flow forecast"
        subtitle="Projected from scheduled bills and income plus your typical everyday spending"
        action={
          <Segmented
            size="sm"
            label="Forecast horizon"
            value={horizon}
            onChange={setHorizon}
            options={[30, 60, 90].map((h) => ({ value: h, label: `${h} days` }))}
          />
        }
      />
      <div className="space-y-5 p-5">
        {error && <ErrorState message={error} onRetry={reload} />}
        {loading && !data && <Skeleton className="h-72" />}
        {data && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-surface-2 p-4">
                <p className="text-xs font-medium text-ink-3">Now (recorded income − expenses)</p>
                <p className="mt-1 text-xl font-bold text-ink tabular">{formatINR(data.startBalance)}</p>
              </div>
              <div className="rounded-xl bg-surface-2 p-4">
                <p className="text-xs font-medium text-ink-3">Expected in {horizon} days</p>
                <p className={cn("mt-1 text-xl font-bold tabular", falling ? "text-negative" : "text-positive")}>{formatINR(data.endBalance.expected)}</p>
                <p className="mt-0.5 text-xs text-ink-3">{data.enoughHistory ? `Likely ${formatINRWhole(data.endBalance.low)} – ${formatINRWhole(data.endBalance.high)}` : "Recurring items only"}</p>
              </div>
              <div className="rounded-xl bg-surface-2 p-4">
                <p className="text-xs font-medium text-ink-3">Coming up</p>
                <p className="mt-1 text-sm font-bold tabular">
                  <span className="text-positive">+{formatINRWhole(data.components.recurringIncome)}</span>
                  <span className="text-ink-3"> / </span>
                  <span className="text-negative">−{formatINRWhole(data.components.recurringExpenses)}</span>
                </p>
                <p className="mt-0.5 text-xs text-ink-3">{data.enoughHistory ? `plus ~${formatINRWhole(data.components.discretionary.expected)} everyday spending` : "from recurring rules"}</p>
              </div>
            </div>

            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={series} margin={{ top: 5, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickFormatter={formatShortDate} {...axisProps} minTickGap={28} />
                  <YAxis tickFormatter={compactINR} {...axisProps} width={56} />
                  <Tooltip content={<ChartTooltip labelFormatter={(d) => formatDate(d)} />} />
                  {data.enoughHistory && <Area type="monotone" dataKey={(d) => [d.low, d.high]} name="Likely range" fill={SERIES.balance} fillOpacity={0.14} stroke="none" isAnimationActive={false} />}
                  <Line type="monotone" dataKey="expected" name="Expected balance" stroke={SERIES.balance} strokeWidth={2.2} dot={false} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {!data.enoughHistory && (
              <p className="flex items-start gap-2 rounded-xl bg-warning-soft px-3 py-2.5 text-[13px] text-warning">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Everyday spending isn't projected yet: it needs at least 4 weeks of history with spending in most of them. Only recurring items are shown until then.
              </p>
            )}

            {data.upcoming.length > 0 && (
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-3">
                  <CalendarClock className="h-4 w-4" aria-hidden /> Scheduled in this period
                </p>
                <ul className="divide-y divide-line rounded-xl border border-line text-sm">
                  {data.upcoming.slice(0, 6).map((u, i) => (
                    <li key={i} className="flex justify-between gap-3 px-4 py-2.5">
                      <span className="truncate text-ink-2">
                        <span className="text-ink-3 tabular">{formatShortDate(u.date)}</span> · {u.description}
                      </span>
                      <Amount value={u.amount} type={u.type} />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-1.5 text-xs text-ink-3">
              {data.backtest && (
                <p>
                  <span className="font-semibold text-ink-2">Accuracy check:</span> using only older data, the model predicted {formatINRWhole(data.backtest.predicted)} of everyday spending for the last 4 weeks; you actually spent {formatINRWhole(data.backtest.actual)}
                  {data.backtest.errorPercent !== null && <> ({data.backtest.errorPercent}% off)</>}.
                </p>
              )}
              {data.irregularIncomeMonthly > 0 && <p>Not counted: irregular income averaging {formatINRWhole(data.irregularIncomeMonthly)}/month over the last 3 months.</p>}
              <button type="button" onClick={() => setShowAssumptions((v) => !v)} aria-expanded={showAssumptions} className="font-semibold text-brand-ink hover:underline">
                {showAssumptions ? "Hide method" : "How is this calculated?"}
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
          </>
        )}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ Insight sentences (all computed from real data)

function buildInsights({ o, transactions }) {
  const out = [];
  const month = resolveRange("month");
  const thisMonth = transactions.filter((t) => t.type === "expense" && inRange(t, month));
  const cats = categoryBreakdown(thisMonth);
  if (cats[0]) out.push({ tone: "neutral", text: `${cats[0].category} is your biggest spending category this month: ${formatINRWhole(cats[0].amount)}, ${formatPercent(cats[0].percent)} of what you've spent.` });

  const change = o.comparison.changePercent;
  if (change !== null) {
    out.push({
      tone: change > 0 ? "negative" : "positive",
      text: `You've spent ${formatPercent(Math.abs(change))} ${change > 0 ? "more" : "less"} than in the same days of last month (${formatINRWhole(o.comparison.spentThisMonth)} vs ${formatINRWhole(o.comparison.spentSamePeriodLastMonth)}).`,
    });
  }

  const months = o.cashFlow.filter((m) => m.savingsRate !== null);
  if (months.length >= 2) {
    const best = months.reduce((a, b) => (b.savingsRate > a.savingsRate ? b : a));
    out.push({ tone: "positive", text: `Your best month for saving was ${longMonth(best.month)}, when you kept ${best.savingsRate}% of your income.` });
  }

  const r = o.recurringVsDiscretionary;
  const totalSplit = r.recurring + r.discretionary;
  if (totalSplit > 0 && r.recurring > 0) {
    out.push({ tone: "neutral", text: `Fixed recurring bills are ${Math.round((r.recurring / totalSplit) * 100)}% of your spending over the last 12 months (${formatINRWhole(r.recurring)}). The rest is flexible.` });
  }

  const weekday = [...o.byWeekday].sort((a, b) => b.amount - a.amount)[0];
  if (weekday?.amount > 0) out.push({ tone: "neutral", text: `${weekday.day} is when you spend the most: ${formatINRWhole(weekday.amount)} across ${weekday.count} transactions in 12 months.` });

  if (o.topMerchants[0]) out.push({ tone: "neutral", text: `Your most frequent big spend is “${o.topMerchants[0].name}”: ${formatINRWhole(o.topMerchants[0].amount)} over ${o.topMerchants[0].count} transactions.` });
  return out;
}

// ------------------------------------------------------------------ Page

export default function Insights() {
  const { transactions, status } = useFinance();
  const { data: o, error, loading, reload } = useApi("/analytics/overview", (b) => b.data, { params: { months: 12 } });
  const [trendView, setTrendView] = useState("cash");

  const current = o?.cashFlow.at(-1);
  const recurringShare = o && o.recurringVsDiscretionary.recurring + o.recurringVsDiscretionary.discretionary > 0 ? Math.round((o.recurringVsDiscretionary.recurring / (o.recurringVsDiscretionary.recurring + o.recurringVsDiscretionary.discretionary)) * 100) : null;

  // Average daily spending this month so far (today counts as a day)
  const month = useMemo(() => resolveRange("month"), []);
  const elapsed = daysBetween(month.start, new Date());
  const spentThisMonth = useMemo(() => sumAmounts(transactions.filter((t) => t.type === "expense" && inRange(t, month))), [transactions, month]);
  const avgDaily = fromPaise(Math.round(toPaise(spentThisMonth) / elapsed));

  // Year to date vs the same days of last year
  const ytd = useMemo(() => {
    const r = resolveRange("year");
    const now = summarize(transactions.filter((t) => inRange(t, r)));
    const before = summarize(transactions.filter((t) => inRange(t, r.prev)));
    return { now, before, hasBefore: before.count > 0 };
  }, [transactions]);

  const biggest = useMemo(() => {
    const r = resolveRange("12m");
    return transactions
      .filter((t) => t.type === "expense" && inRange(t, r))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
  }, [transactions]);

  // Month-over-month table: last 6 months, newest first, with change in spending vs the month before
  const mom = useMemo(() => {
    if (!o) return [];
    const rows = o.cashFlow.map((m, i, arr) => ({ ...m, spendChange: i > 0 ? percentChange(m.expense, arr[i - 1].expense) : null }));
    return rows.slice(-6).reverse();
  }, [o]);

  const insights = useMemo(() => (o ? buildInsights({ o, transactions }) : []), [o, transactions]);
  const hasAnyData = o && o.cashFlow.some((m) => m.income || m.expense);

  return (
    <>
      <PageHeader title="Insights" description="Trends from the last 12 months, calculated on the server from your transactions, plus a cash-flow forecast." />

      {error && <ErrorState className="mb-5" message={error} onRetry={reload} />}

      <section aria-label="Key figures" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Spent this month"
          value={o ? formatINR(o.comparison.spentThisMonth) : "—"}
          icon={Receipt}
          loading={loading && !o}
          delta={o?.comparison.changePercent ?? null}
          deltaGoodWhen="down"
          compareCaption="vs same days last month"
          caption="No spending in the same days last month"
        />
        <StatCard label="Average daily spend" value={formatINR(avgDaily)} icon={CalendarDays} loading={status === "loading"} caption={`This month, over ${elapsed} day${elapsed === 1 ? "" : "s"}`} />
        <StatCard
          label="Savings rate this month"
          value={current ? formatPercent(current.savingsRate) : "—"}
          icon={Gauge}
          loading={loading && !o}
          caption={current ? `${formatINRWhole(current.income)} in · ${formatINRWhole(current.expense)} out` : ""}
        />
        <StatCard
          label="Recurring share of spending"
          value={recurringShare === null ? "—" : `${recurringShare}%`}
          icon={Repeat}
          loading={loading && !o}
          caption={o ? `${formatINRWhole(o.recurringVsDiscretionary.recurring)} fixed · ${formatINRWhole(o.recurringVsDiscretionary.discretionary)} flexible` : ""}
        />
      </section>

      {o && !hasAnyData ? (
        <Card className="mt-5">
          <EmptyState icon={Lightbulb} title="Insights appear once you have transactions" description="Add income and expenses, or import a bank statement, and your trends will show up here." />
        </Card>
      ) : (
        <>
          {insights.length > 0 && (
            <Card className="mt-5" aria-labelledby="ins-title">
              <CardHeader id="ins-title" icon={Lightbulb} title="What stands out" subtitle="Plain-language observations from your own numbers" />
              <ul className="grid gap-3 p-5 md:grid-cols-2">
                {insights.map((i) => (
                  <li key={i.text} className="flex gap-3 rounded-xl border border-line p-3.5 text-sm text-ink-2">
                    <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", i.tone === "positive" ? "bg-positive" : i.tone === "negative" ? "bg-negative" : "bg-info")} aria-hidden />
                    {i.text}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <div className="mt-5">
            <Forecast />
          </div>

          <Card className="mt-5" aria-labelledby="trend-title">
            <CardHeader
              id="trend-title"
              title={trendView === "cash" ? "Income vs expenses by month" : "Savings rate by month"}
              subtitle="Last 12 months"
              action={
                <Segmented
                  size="sm"
                  label="Trend view"
                  value={trendView}
                  onChange={setTrendView}
                  options={[
                    { value: "cash", label: "Cash flow" },
                    { value: "savings", label: "Savings rate" },
                  ]}
                />
              }
            />
            <div className="h-72 px-2 pb-4 pt-4">
              {loading && !o ? (
                <Skeleton className="mx-3 h-full" />
              ) : o && trendView === "cash" ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={o.cashFlow} margin={{ top: 5, right: 12, left: 4, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} />
                    <YAxis tickFormatter={compactINR} {...axisProps} width={56} />
                    <Tooltip cursor={{ fill: "var(--color-surface-2)" }} content={<ChartTooltip labelFormatter={longMonth} />} />
                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    <Bar dataKey="income" name="Income" fill={SERIES.income} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                    <Bar dataKey="expense" name="Expenses" fill={SERIES.expense} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                    <Line type="monotone" dataKey="net" name="Net" stroke={SERIES.net} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : o ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={o.cashFlow} margin={{ top: 5, right: 12, left: 4, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} />
                    <YAxis tickFormatter={(v) => `${v}%`} {...axisProps} width={44} />
                    <ReferenceLine y={0} stroke="var(--color-line-strong)" />
                    <Tooltip content={<ChartTooltip labelFormatter={longMonth} valueFormatter={(v) => (v === null ? "No income" : `${v}%`)} />} />
                    <Line type="monotone" dataKey="savingsRate" name="Savings rate" stroke={SERIES.income} strokeWidth={2.2} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : null}
            </div>
          </Card>

          {o && (
            <Card className="mt-5 overflow-hidden" aria-labelledby="mom-title">
              <CardHeader id="mom-title" title="Month over month" subtitle="The last 6 months, newest first" />
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="border-y border-line bg-surface-2/60 text-left text-xs uppercase tracking-wide text-ink-3">
                    <tr>
                      <th scope="col" className="px-5 py-2.5 font-semibold">Month</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">Income</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">Expenses</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">Net</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">Saved</th>
                      <th scope="col" className="px-5 py-2.5 text-right font-semibold">Spending change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {mom.map((m) => (
                      <tr key={m.month}>
                        <th scope="row" className="px-5 py-3 text-left font-medium text-ink">{longMonth(m.month)}</th>
                        <td className="px-3 py-3 text-right text-ink-2 tabular">{formatINRWhole(m.income)}</td>
                        <td className="px-3 py-3 text-right text-ink-2 tabular">{formatINRWhole(m.expense)}</td>
                        <td className={cn("px-3 py-3 text-right font-semibold tabular", m.net < 0 ? "text-negative" : "text-positive")}>{m.net < 0 ? "−" : "+"}{formatINRWhole(Math.abs(m.net))}</td>
                        <td className="px-3 py-3 text-right text-ink-2 tabular">{formatPercent(m.savingsRate)}</td>
                        <td className="px-5 py-3 text-right">
                          {m.spendChange === null ? <span className="text-xs text-ink-3">—</span> : <Badge tone={Math.abs(m.spendChange) < 0.05 ? "neutral" : m.spendChange > 0 ? "negative" : "positive"}>{m.spendChange > 0 ? "+" : ""}{formatPercent(m.spendChange)}</Badge>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="px-5 py-3 text-xs text-ink-3">
                {ytd.hasBefore
                  ? `Year to date you've earned ${formatINRWhole(ytd.now.income)} and spent ${formatINRWhole(ytd.now.expenses)}; spending is ${(() => {
                      const c = percentChange(ytd.now.expenses, ytd.before.expenses);
                      return c === null ? "not comparable" : `${c > 0 ? "up" : "down"} ${formatPercent(Math.abs(c))}`;
                    })()} on the same period last year.`
                  : `Year to date you've earned ${formatINRWhole(ytd.now.income)} and spent ${formatINRWhole(ytd.now.expenses)}. A year-over-year comparison appears once you have last year's data.`}
              </p>
            </Card>
          )}

          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card aria-labelledby="cat-trend-title">
              <CardHeader id="cat-trend-title" title="Category comparison" subtitle="Your top categories, month by month" />
              <div className="h-72 px-2 pb-4 pt-4">
                {!o ? (
                  <Skeleton className="mx-3 h-full" />
                ) : o.topCategories.length === 0 ? (
                  <EmptyState compact title="No expenses yet" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={o.categoryTrends} margin={{ top: 5, right: 12, left: 4, bottom: 0 }}>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" />
                      <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} />
                      <YAxis tickFormatter={compactINR} {...axisProps} width={56} />
                      <Tooltip cursor={{ fill: "var(--color-surface-2)" }} content={<ChartTooltip labelFormatter={longMonth} />} />
                      <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                      {o.topCategories.map((c, i) => (
                        <Bar key={c} dataKey={c} stackId="cat" fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} maxBarSize={30} isAnimationActive={false} />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card aria-labelledby="big-title">
              <CardHeader id="big-title" icon={Receipt} title="Biggest expenses" subtitle="Largest single transactions, last 12 months" />
              <div className="px-3 pb-3 pt-2">
                {biggest.length === 0 ? (
                  <EmptyState compact title="No expenses yet" />
                ) : (
                  <ol className="divide-y divide-line">
                    {biggest.map((t, i) => (
                      <li key={t.id} className="flex items-center gap-3 px-2 py-2.5">
                        <span className="w-4 text-center text-xs font-semibold text-ink-3 tabular">{i + 1}</span>
                        <CategoryAvatar category={t.category} type={t.type} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-ink">{t.description || t.category}</p>
                          <p className="text-xs text-ink-3">
                            {t.category} · {formatDate(t.date)}
                          </p>
                        </div>
                        <Amount value={t.amount} type={t.type} className="text-sm" />
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </Card>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card aria-labelledby="merch-title">
              <CardHeader id="merch-title" icon={Store} title="Where your money goes most" subtitle="By description, last 12 months" />
              <div className="p-5">
                {!o ? (
                  <Skeleton className="h-48" />
                ) : o.topMerchants.length === 0 ? (
                  <EmptyState compact title="No expenses yet" />
                ) : (
                  <ul className="space-y-3">
                    {o.topMerchants.map((m) => (
                      <li key={m.name}>
                        <div className="mb-1.5 flex justify-between gap-3 text-sm">
                          <span className="truncate text-ink-2">
                            {m.name} <span className="text-ink-3">· {m.count}×</span>
                          </span>
                          <span className="font-semibold text-ink tabular">{formatINRWhole(m.amount)}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                          <div className="h-full rounded-full bg-[#3b6fd4]" style={{ width: `${(m.amount / (o.topMerchants[0].amount || 1)) * 100}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>

            <Card aria-labelledby="wd-title">
              <CardHeader id="wd-title" title="Spending by day of the week" subtitle="Last 12 months" />
              <div className="h-60 px-2 pb-4 pt-4">
                {o && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={o.byWeekday} margin={{ top: 5, right: 12, left: 4, bottom: 0 }}>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" />
                      <XAxis dataKey="day" {...axisProps} />
                      <YAxis tickFormatter={compactINR} {...axisProps} width={56} />
                      <Tooltip cursor={{ fill: "var(--color-surface-2)" }} content={<ChartTooltip />} />
                      <Bar dataKey="amount" name="Spent" fill={SERIES.balance} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
              {o?.comparison.yearOverYearPercent != null && (
                <p className="px-5 pb-4 text-xs text-ink-3">
                  This month vs the same month last year: {o.comparison.yearOverYearPercent > 0 ? "+" : ""}
                  {o.comparison.yearOverYearPercent}%.
                </p>
              )}
            </Card>
          </div>
        </>
      )}
      <div className="sr-only" aria-live="polite">
        {loading ? "Loading insights" : ""}
      </div>
    </>
  );
}
