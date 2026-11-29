import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from "recharts";
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChartPie, Goal, Landmark, PiggyBank, Plus, Receipt, Target, Wallet, BarChart3 } from "lucide-react";
import {
  axisProps,
  Badge,
  Button,
  Card,
  CardHeader,
  CATEGORY_COLORS,
  ChartTooltip,
  EmptyState,
  ErrorState,
  PageHeader,
  Progress,
  Segmented,
  Select,
  SERIES,
  Skeleton,
  StatCard,
} from "../components/ui";
import { TransactionRow } from "../components/transactions/parts";
import { useTransactionForm } from "../components/transactions/form-context";
import { useFinance } from "../context/finance-context";
import { useApi } from "../lib/useApi";
import {
  RANGE_PRESETS,
  cashFlowSeries,
  categoryBreakdown,
  defaultGranularity,
  granularitiesFor,
  inRange,
  percentChange,
  resolveRange,
  summarize,
  toPaise,
  fromPaise,
} from "../lib/finance";
import { compactINR, formatINR, formatINRWhole, formatPercent } from "../lib/format";

const RANGE_KEY = "dashboardRange";
const readRange = () => {
  try {
    return localStorage.getItem(RANGE_KEY) || "month";
  } catch {
    return "month";
  }
};

const greeting = (h) => (h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");

// ------------------------------------------------------------------ Cash flow

function CashFlowCard({ list, range, loading }) {
  const allowed = granularitiesFor(range);
  const [picked, setPicked] = useState(null);
  const granularity = picked && allowed[picked] ? picked : defaultGranularity(range);
  const series = useMemo(() => cashFlowSeries(list, range, granularity), [list, range, granularity]);
  const totals = useMemo(() => summarize(list), [list]);
  const hasData = series.some((b) => b.income || b.expense);

  return (
    <Card className="flex flex-col lg:col-span-2" aria-labelledby="cf-title">
      <CardHeader
        id="cf-title"
        title="Cash flow"
        subtitle={`Income vs expenses · ${range.label.toLowerCase()}`}
        action={
          <Segmented
            size="sm"
            label="Group by"
            value={granularity}
            onChange={setPicked}
            options={[
              { value: "daily", label: "Daily", disabled: !allowed.daily, disabledReason: "Too many days for this range" },
              { value: "weekly", label: "Weekly", disabled: !allowed.weekly, disabledReason: "Range too short or long for weeks" },
              { value: "monthly", label: "Monthly", disabled: !allowed.monthly, disabledReason: "Range shorter than 2 months" },
            ]}
          />
        }
      />
      <dl className="grid grid-cols-3 gap-4 px-5 pt-4">
        {[
          ["Income", totals.income, "bg-[#10b981]"],
          ["Expenses", totals.expenses, "bg-[#e5484d]"],
          ["Net", totals.net, null],
        ].map(([label, value, dot]) => (
          <div key={label} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-3">
              {dot && <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />}
              {label}
            </dt>
            <dd className={`mt-0.5 truncate text-base font-bold tabular sm:text-lg ${label === "Net" ? (value < 0 ? "text-negative" : "text-positive") : "text-ink"}`}>
              {loading ? <Skeleton className="h-6 w-20" /> : label === "Net" && value > 0 ? `+${formatINRWhole(value)}` : formatINRWhole(value)}
            </dd>
          </div>
        ))}
      </dl>
      <div className="h-[260px] px-2 pb-4 pt-4 sm:h-[290px] lg:h-auto lg:min-h-[290px] lg:flex-1">
        {loading ? (
          <Skeleton className="mx-3 h-full" />
        ) : !hasData ? (
          <EmptyState compact icon={BarChart3} title="No transactions in this period" description="Pick a longer range or add a transaction." />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ top: 4, right: 12, left: 4, bottom: 0 }} barGap={2} barCategoryGap={series.length > 20 ? "18%" : "28%"}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="label" {...axisProps} minTickGap={16} />
              <YAxis {...axisProps} tickFormatter={compactINR} width={52} />
              <Tooltip cursor={{ fill: "var(--color-surface-2)" }} content={<ChartTooltip />} />
              <Bar dataKey="income" name="Income" fill={SERIES.income} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              <Bar dataKey="expense" name="Expenses" fill={SERIES.expense} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ Expense distribution

function DistributionCard({ list, range, loading }) {
  const [active, setActive] = useState(null);
  const data = useMemo(() => {
    const all = categoryBreakdown(list.filter((t) => t.type === "expense"));
    if (all.length <= 6) return all;
    // Keep the chart readable: top 5 plus everything else as "Other categories"
    const rest = all.slice(5);
    const restPaise = rest.reduce((a, c) => a + toPaise(c.amount), 0);
    return [...all.slice(0, 5), { category: "Other categories", amount: fromPaise(restPaise), percent: Math.round(rest.reduce((a, c) => a + c.percent, 0) * 10) / 10, group: rest.map((c) => c.category) }];
  }, [list]);
  const total = data.reduce((a, c) => a + toPaise(c.amount), 0) / 100;
  const selected = data.find((d) => d.category === active);
  const shown = selected ?? { category: "Total spent", amount: total };
  const link = selected && !selected.group ? `/transactions?type=expense&range=${range.id}&category=${encodeURIComponent(selected.category)}` : `/transactions?type=expense&range=${range.id}`;

  return (
    <Card className="flex flex-col" aria-labelledby="dist-title">
      <CardHeader id="dist-title" title="Spending by category" subtitle={range.label} />
      {loading ? (
        <div className="p-5">
          <Skeleton className="mx-auto h-44 w-44 rounded-full" />
        </div>
      ) : data.length === 0 ? (
        <EmptyState compact icon={ChartPie} title="No spending yet" description="Expenses in this period will be broken down here." />
      ) : (
        <div className="flex flex-1 flex-col px-5 pb-5">
          <div className="relative mx-auto mt-2 h-[176px] w-[176px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="amount"
                  nameKey="category"
                  innerRadius={60}
                  outerRadius={84}
                  paddingAngle={data.length > 1 ? 2 : 0}
                  stroke="none"
                  isAnimationActive={false}
                  onClick={(d) => setActive((a) => (a === d.category ? null : d.category))}
                >
                  {data.map((d, i) => (
                    <Cell key={d.category} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} opacity={active && active !== d.category ? 0.25 : 1} className="cursor-pointer" />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="max-w-[110px] truncate text-[11px] font-medium text-ink-3">{shown.category}</span>
              <span className="text-lg font-bold text-ink tabular">{compactINR(shown.amount)}</span>
              {selected && <span className="text-[11px] font-semibold text-ink-3">{formatPercent(selected.percent)}</span>}
            </div>
          </div>
          <ul className="mt-4 space-y-0.5" aria-label="Categories (select to highlight)">
            {data.map((d, i) => (
              <li key={d.category}>
                <button
                  type="button"
                  aria-pressed={active === d.category}
                  onClick={() => setActive((a) => (a === d.category ? null : d.category))}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-surface-2 ${active === d.category ? "bg-surface-2" : ""}`}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-ink-2">{d.category}</span>
                  <span className="text-xs text-ink-3 tabular">{formatPercent(d.percent)}</span>
                  <span className="w-[84px] text-right font-semibold text-ink tabular">{formatINRWhole(d.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
          <Link to={link} className="mt-auto inline-flex items-center gap-1 pt-3 text-[13px] font-semibold text-brand-ink hover:underline">
            {selected && !selected.group ? `View ${selected.category} transactions` : "View all expenses"} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ Recent activity

function RecentCard({ transactions, accountName, loading }) {
  const { openForm } = useTransactionForm();
  const recent = transactions.slice(0, 7);
  return (
    <Card className="flex flex-col lg:col-span-2" aria-labelledby="recent-title">
      <CardHeader
        id="recent-title"
        title="Recent transactions"
        subtitle="Your latest activity across all accounts"
        action={
          <Link to="/transactions" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-ink hover:underline">
            View all <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        }
      />
      <div className="px-3 pb-3 pt-2">
        {loading ? (
          <div className="space-y-2 px-2 py-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : recent.length === 0 ? (
          <EmptyState
            compact
            icon={Receipt}
            title="No transactions yet"
            description="Add your first income or expense to see your finances come together."
            action={
              <Button icon={Plus} size="sm" onClick={() => openForm({ type: "expense" })}>
                Add transaction
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-line">
            {recent.map((t) => (
              <li key={t.id}>
                <TransactionRow t={t} accountName={accountName(t.accountId)} onClick={() => openForm({ transaction: t })} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ Budgets

const BUDGET_TONE = { exceeded: "negative", warning: "warning", paused: "navy", on_track: "positive" };

function BudgetsCard() {
  const { data, error, loading, reload } = useApi("/budgets", (b) => b.data);
  const budgets = useMemo(
    () =>
      (data ?? [])
        .filter((b) => !b.archived && b.progress && b.status !== "paused")
        .sort((a, b) => b.progress.percentUsed - a.progress.percentUsed)
        .slice(0, 4),
    [data],
  );
  return (
    <Card className="flex flex-col" aria-labelledby="budget-title">
      <CardHeader
        id="budget-title"
        title="Budgets"
        subtitle="Current period"
        action={
          <Link to="/budgets" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-ink hover:underline">
            Manage <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        }
      />
      <div className="flex-1 px-5 pb-5 pt-4">
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <div className="space-y-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : budgets.length === 0 ? (
          <EmptyState compact icon={Target} title="No active budgets" description="Set a monthly limit for a category to track it here." action={<Link to="/budgets" className="text-[13px] font-semibold text-brand-ink hover:underline">Create a budget</Link>} />
        ) : (
          <ul className="space-y-5">
            {budgets.map((b) => {
              const p = b.progress;
              const tone = BUDGET_TONE[p.state] ?? "brand";
              return (
                <li key={b._id}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-medium text-ink">{b.name || b.category || "Overall spending"}</span>
                    {p.state === "exceeded" ? (
                      <Badge tone="negative">Over by {formatINRWhole(-p.remaining)}</Badge>
                    ) : (
                      <span className="shrink-0 text-xs text-ink-3 tabular">{formatINRWhole(p.remaining)} left</span>
                    )}
                  </div>
                  <Progress value={p.percentUsed} tone={tone} label={`${b.name || b.category || "Overall"}: ${p.percentUsed}% used`} />
                  <p className="mt-1.5 text-xs text-ink-3 tabular">
                    {formatINRWhole(p.spent)} of {formatINRWhole(b.amount)} · {formatPercent(p.percentUsed)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ Net worth

function NetWorthCard() {
  const { data, error, loading, reload } = useApi("/networth", (b) => b.data);
  const history = (data?.history ?? []).map((h) => ({
    ...h,
    label: new Date(`${h.month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "2-digit" }),
  }));
  const prev = history.length >= 2 ? history.at(-2).net : null;
  const change = data && prev !== null ? fromPaise(toPaise(data.totals.net) - toPaise(prev)) : null;

  return (
    <Card className="flex flex-col lg:col-span-2" aria-labelledby="nw-title">
      <CardHeader
        id="nw-title"
        title="Net worth"
        subtitle="Assets minus liabilities, recorded monthly"
        action={
          <Link to="/networth" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-ink hover:underline">
            Details <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        }
      />
      <div className="flex-1 px-5 pb-5 pt-4">
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <Skeleton className="h-52" />
        ) : !data || data.items.length === 0 ? (
          <EmptyState compact icon={Landmark} title="Track what you own and owe" description="Add assets like savings and investments, and liabilities like loans, to follow your net worth." action={<Link to="/networth" className="text-[13px] font-semibold text-brand-ink hover:underline">Add assets</Link>} />
        ) : (
          <div className="grid gap-5 sm:grid-cols-[200px_1fr]">
            <dl className="grid grid-cols-3 gap-3 sm:grid-cols-1 sm:content-start sm:gap-4">
              <div>
                <dt className="text-xs font-medium text-ink-3">Net worth</dt>
                <dd className="mt-0.5 text-xl font-bold text-ink tabular">{formatINRWhole(data.totals.net)}</dd>
                {history.length >= 2 && (
                  <dd className="mt-1 text-xs text-ink-3">
                    <span className={change >= 0 ? "font-semibold text-positive" : "font-semibold text-negative"}>
                      {change >= 0 ? "+" : "−"}
                      {formatINRWhole(Math.abs(change))}
                    </span>{" "}
                    since {history.at(-2).label}
                  </dd>
                )}
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-3">Assets</dt>
                <dd className="mt-0.5 text-sm font-semibold text-positive tabular">{formatINRWhole(data.totals.assets)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-3">Liabilities</dt>
                <dd className="mt-0.5 text-sm font-semibold text-negative tabular">{formatINRWhole(data.totals.liabilities)}</dd>
              </div>
            </dl>
            <div className="h-48">
              {history.length < 2 ? (
                <div className="grid h-full place-items-center rounded-xl bg-surface-2 px-6 text-center text-[13px] text-ink-3">
                  A trend appears once there are two months of history. Your net worth is recorded each month you update it.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history} margin={{ top: 4, right: 8, left: 4, bottom: 0 }}>
                    <defs>
                      <linearGradient id="nwFill" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor={SERIES.balance} stopOpacity={0.25} />
                        <stop offset="100%" stopColor={SERIES.balance} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="label" {...axisProps} />
                    <YAxis {...axisProps} tickFormatter={compactINR} width={52} />
                    <Tooltip content={<ChartTooltip />} />
                    <Area type="monotone" dataKey="net" name="Net worth" stroke={SERIES.balance} strokeWidth={2} fill="url(#nwFill)" isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ Goals

function GoalsCard() {
  const { data, error, loading, reload } = useApi("/goals", (b) => b.data);
  const goals = (data?.goals ?? []).filter((g) => g.status === "active").slice(0, 3);
  return (
    <Card className="flex flex-col" aria-labelledby="goals-title">
      <CardHeader
        id="goals-title"
        title="Savings goals"
        subtitle={data?.summary ? `${formatINRWhole(data.summary.totalSaved)} saved of ${formatINRWhole(data.summary.totalTarget)}` : undefined}
        action={
          <Link to="/goals" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-ink hover:underline">
            All goals <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        }
      />
      <div className="flex-1 px-5 pb-5 pt-4">
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <div className="space-y-5">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : goals.length === 0 ? (
          <EmptyState compact icon={Goal} title="No active goals" description="Save towards an emergency fund, a trip or a new laptop." action={<Link to="/goals" className="text-[13px] font-semibold text-brand-ink hover:underline">Create a goal</Link>} />
        ) : (
          <ul className="space-y-5">
            {goals.map((g) => (
              <li key={g._id}>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium text-ink">{g.name}</span>
                  <span className="shrink-0 text-xs font-semibold text-ink-2 tabular">{formatPercent(g.progress.percent)}</span>
                </div>
                <Progress value={g.progress.percent} tone={g.progress.achieved ? "positive" : "brand"} label={`${g.name}: ${g.progress.percent}% saved`} />
                <p className="mt-1.5 flex justify-between gap-2 text-xs text-ink-3 tabular">
                  <span>
                    {formatINRWhole(g.progress.saved)} of {formatINRWhole(g.targetAmount)}
                  </span>
                  {g.targetDate && <span>by {new Date(g.targetDate).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</span>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ Page

export default function Dashboard({ user }) {
  const { transactions, accounts, accountsTotal, accountName, status, error, refresh } = useFinance();
  const [rangeId, setRangeId] = useState(readRange);
  const loading = status === "loading";

  const earliestTime = transactions.length ? new Date(transactions.at(-1).date).getTime() : null;
  const range = useMemo(() => resolveRange(rangeId, new Date(), earliestTime === null ? null : new Date(earliestTime)), [rangeId, earliestTime]);

  const current = useMemo(() => transactions.filter((t) => inRange(t, range)), [transactions, range]);
  const previous = useMemo(() => (range.prev ? transactions.filter((t) => inRange(t, range.prev)) : null), [transactions, range]);
  const cur = useMemo(() => summarize(current), [current]);
  const prev = useMemo(() => (previous ? summarize(previous) : null), [previous]);

  // Balance: accounts total (opening balances + income − expenses; transfers net to zero),
  // falling back to all-time income − expenses if accounts couldn't be loaded.
  const allTime = useMemo(() => summarize(transactions), [transactions]);
  const balance = accountsTotal ?? allTime.net;
  const balanceAtStart = fromPaise(toPaise(balance) - toPaise(cur.net));
  const sparkGranularity = defaultGranularity(range);
  const sparkSeries = useMemo(() => cashFlowSeries(current, range, sparkGranularity), [current, range, sparkGranularity]);
  const balanceSpark = useMemo(() => {
    const out = [];
    let paise = toPaise(balanceAtStart);
    for (const s of sparkSeries) {
      paise += toPaise(s.income) - toPaise(s.expense);
      out.push(fromPaise(paise));
    }
    return out;
  }, [sparkSeries, balanceAtStart]);

  const setRange = (id) => {
    setRangeId(id);
    try {
      localStorage.setItem(RANGE_KEY, id);
    } catch {
      /* not remembered */
    }
  };

  const now = new Date();
  const firstName = (user?.name || "").trim().split(/\s+/)[0];
  const savingsDelta = cur.savingsRate !== null && prev?.savingsRate != null ? Math.round((cur.savingsRate - prev.savingsRate) * 10) / 10 : null;
  const compareCaption = range.prev ? "vs previous period" : undefined;

  return (
    <>
      <PageHeader
        eyebrow={now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        title={`${greeting(now.getHours())}${firstName ? `, ${firstName}` : ""}`}
        description="Here's where your money stands."
        actions={
          <div className="w-[170px]">
            <label htmlFor="dash-range" className="sr-only">
              Date range
            </label>
            <Select id="dash-range" value={rangeId} onChange={(e) => setRange(e.target.value)}>
              {RANGE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
          </div>
        }
      />

      {error && <ErrorState className="mb-5" message={error} onRetry={refresh} />}

      <section aria-label="Summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total balance"
          value={formatINR(balance)}
          icon={Wallet}
          tone="brand"
          loading={loading}
          caption={accounts.length > 1 ? `Across ${accounts.length} accounts` : "All accounts"}
          spark={balanceSpark}
          sparkColor={SERIES.balance}
        />
        <StatCard
          label="Income"
          value={formatINR(cur.income)}
          icon={ArrowUpRight}
          tone="positive"
          loading={loading}
          delta={prev ? percentChange(cur.income, prev.income) : undefined}
          deltaGoodWhen="up"
          compareCaption={compareCaption}
          caption={`${cur.incomeCount} transactions`}
          spark={sparkSeries.map((s) => s.income)}
          sparkColor={SERIES.income}
        />
        <StatCard
          label="Expenses"
          value={formatINR(cur.expenses)}
          icon={ArrowDownRight}
          tone="negative"
          loading={loading}
          delta={prev ? percentChange(cur.expenses, prev.expenses) : undefined}
          deltaGoodWhen="down"
          compareCaption={compareCaption}
          caption={`${cur.expenseCount} transactions`}
          spark={sparkSeries.map((s) => s.expense)}
          sparkColor={SERIES.expense}
        />
        <StatCard
          label="Savings rate"
          value={formatPercent(cur.savingsRate)}
          icon={PiggyBank}
          loading={loading}
          delta={prev ? savingsDelta : undefined}
          compareCaption={cur.savingsRate === null ? undefined : `${cur.net >= 0 ? formatINRWhole(cur.net) + " saved" : formatINRWhole(-cur.net) + " overspent"}`}
          deltaUnit=" pts"
          caption={cur.savingsRate === null ? "No income in this period" : `${cur.net >= 0 ? formatINRWhole(cur.net) + " saved" : formatINRWhole(-cur.net) + " overspent"}`}
        />
      </section>
      <p className="mt-2 text-xs text-ink-3">
        {range.label}
        {range.prev && ` · compared with ${range.prev.start.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${range.prev.end.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`}
      </p>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <CashFlowCard list={current} range={range} loading={loading} />
        <DistributionCard list={current} range={range} loading={loading} />
        <RecentCard transactions={transactions} accountName={accountName} loading={loading} />
        <BudgetsCard />
        <NetWorthCard />
        <GoalsCard />
      </div>
    </>
  );
}
