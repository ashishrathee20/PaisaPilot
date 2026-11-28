import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Target,
  X,
} from "lucide-react";
import { API_BASE, authHeaders } from "../lib/api";
import { formatINR } from "../lib/format";

const CATEGORIES = [
  "Food",
  "Housing",
  "Transport",
  "Shopping",
  "Entertainment",
  "Utilities",
  "Healthcare",
  "Other",
];
const DEFAULT_THRESHOLDS = [50, 75, 90, 100];
const THRESHOLD_OPTIONS = [50, 75, 90, 100];

const STATE_STYLES = {
  on_track: { bar: "bg-indigo-500", chip: "bg-indigo-50 text-indigo-700", label: "On track" },
  warning: { bar: "bg-amber-500", chip: "bg-amber-50 text-amber-700", label: "Close to limit" },
  exceeded: { bar: "bg-rose-500", chip: "bg-rose-50 text-rose-700", label: "Over budget" },
  paused: { bar: "bg-gray-400", chip: "bg-gray-100 text-gray-600", label: "Paused" },
};

const budgetTitle = (b) => b.name || (b.category ? b.category : "All expenses");
const periodWord = (p) => (p === "weekly" ? "week" : "month");
const errorMessage = (err, fallback) => err?.response?.data?.message || fallback;

const api = {
  list: () => axios.get(`${API_BASE}/budgets`, { headers: authHeaders() }),
  suggestions: () => axios.get(`${API_BASE}/budgets/suggestions`, { headers: authHeaders() }),
  create: (body) => axios.post(`${API_BASE}/budgets`, body, { headers: authHeaders() }),
  update: (id, body) => axios.put(`${API_BASE}/budgets/${id}`, body, { headers: authHeaders() }),
  setStatus: (id, status) =>
    axios.patch(`${API_BASE}/budgets/${id}/status`, { status }, { headers: authHeaders() }),
  archive: (id) => axios.delete(`${API_BASE}/budgets/${id}`, { headers: authHeaders() }),
};

// ---------------------------------------------------------------------------

function ProgressBar({ percent, state, thresholds }) {
  const style = STATE_STYLES[state] ?? STATE_STYLES.on_track;
  return (
    <div
      className="relative h-2.5 w-full rounded-full bg-gray-100 overflow-hidden"
      role="progressbar"
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-all duration-500 ${style.bar}`}
        style={{ width: `${Math.min(100, percent)}%` }}
      />
      {thresholds
        .filter((t) => t < 100)
        .map((t) => (
          <span
            key={t}
            className="absolute top-0 h-full w-px bg-white/80"
            style={{ left: `${t}%` }}
            title={`Alert at ${t}%`}
          />
        ))}
    </div>
  );
}

function BudgetCard({ budget, onEdit, onToggle, onArchive, busy }) {
  const p = budget.progress;
  const style = STATE_STYLES[p.state] ?? STATE_STYLES.on_track;
  const word = periodWord(budget.period);

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 md:p-5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-gray-900 truncate" title={budgetTitle(budget)}>
            {budgetTitle(budget)}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {budget.period === "weekly" ? "Weekly" : "Monthly"} ·{" "}
            {budget.category ? "Category budget" : "Overall budget"}
          </p>
        </div>
        <span className={`shrink-0 text-xs font-medium px-2 py-1 rounded-full ${style.chip}`}>
          {style.label}
        </span>
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2">
        <p className="text-xl font-bold text-gray-900">{formatINR(p.spent)}</p>
        <p className="text-sm text-gray-500">of {formatINR(budget.amount)}</p>
      </div>
      <div className="mt-2">
        <ProgressBar percent={p.percentUsed} state={p.state} thresholds={budget.alertThresholds} />
      </div>
      <div className="mt-2 flex justify-between text-xs text-gray-500">
        <span>{p.percentUsed}% used</span>
        <span>
          {p.daysLeft} day{p.daysLeft === 1 ? "" : "s"} left
        </span>
      </div>

      <div className="mt-4 space-y-1.5 text-sm">
        {p.remaining >= 0 ? (
          <p className="text-gray-700">
            <span className="font-medium">{formatINR(p.remaining)}</span> left this {word}
            {p.state !== "paused" && p.remaining > 0 && (
              <>
                {" "}· about <span className="font-medium">{formatINR(p.dailyAllowance)}</span>/day
              </>
            )}
          </p>
        ) : (
          <p className="text-rose-700 font-medium">
            {formatINR(Math.abs(p.remaining))} over budget
          </p>
        )}
        {p.projectedSpend !== null && p.state !== "paused" && (
          <p className={p.projectedOverBy > 0 ? "text-amber-700" : "text-gray-500"}>
            Estimate: at this pace you'll spend {formatINR(p.projectedSpend)} by the end of the{" "}
            {word}
            {p.projectedOverBy > 0 && <> ({formatINR(p.projectedOverBy)} over)</>}.
          </p>
        )}
        {p.transactionCount === 0 && (
          <p className="text-gray-400 text-xs">No matching expenses yet this {word}.</p>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-gray-100 flex flex-wrap items-center gap-1">
        <button
          onClick={() => onEdit(budget)}
          disabled={busy}
          className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg disabled:opacity-50"
        >
          <Pencil className="w-4 h-4" /> Edit
        </button>
        <button
          onClick={() => onToggle(budget)}
          disabled={busy}
          className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg disabled:opacity-50"
        >
          {budget.status === "paused" ? (
            <>
              <Play className="w-4 h-4" /> Resume
            </>
          ) : (
            <>
              <Pause className="w-4 h-4" /> Pause
            </>
          )}
        </button>
        <button
          onClick={() => onArchive(budget)}
          disabled={busy}
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg disabled:opacity-50"
        >
          <Archive className="w-4 h-4" /> Archive
        </button>
      </div>
    </div>
  );
}

function BudgetForm({ initial, existing, onCancel, onSaved }) {
  const isEdit = Boolean(initial?._id);
  const [form, setForm] = useState(() => ({
    category: initial?.category ?? "Food",
    period: initial?.period ?? "monthly",
    amount: initial?.amount ?? "",
    name: initial?.name ?? "",
    alertThresholds: initial?.alertThresholds ?? DEFAULT_THRESHOLDS,
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const duplicate =
    !isEdit &&
    existing.some((b) => b.period === form.period && (b.category ?? null) === (form.category || null));

  const toggleThreshold = (t) =>
    setForm((f) => ({
      ...f,
      alertThresholds: f.alertThresholds.includes(t)
        ? f.alertThresholds.filter((x) => x !== t)
        : [...f.alertThresholds, t].sort((a, b) => a - b),
    }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount < 1) {
      setError("Enter a budget of at least ₹1.");
      return;
    }
    setSaving(true);
    try {
      const body = {
        amount,
        alertThresholds: form.alertThresholds,
        ...(form.name.trim() ? { name: form.name.trim() } : {}),
      };
      if (isEdit) await api.update(initial._id, body);
      else await api.create({ ...body, category: form.category || null, period: form.period });
      onSaved(isEdit ? "Budget updated" : "Budget created");
    } catch (err) {
      setError(errorMessage(err, "Could not save the budget."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
      onClick={onCancel}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl p-5 space-y-4"
        aria-labelledby="budget-form-title"
      >
        <div className="flex items-center justify-between">
          <h2 id="budget-form-title" className="text-lg font-semibold text-gray-900">
            {isEdit ? `Edit ${budgetTitle(initial)}` : "New budget"}
          </h2>
          <button type="button" onClick={onCancel} aria-label="Close" className="p-1.5 rounded-lg hover:bg-gray-100">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {!isEdit && (
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Category</span>
              <select
                value={form.category ?? ""}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">All expenses</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Period</span>
              <select
                value={form.period}
                onChange={(e) => setForm({ ...form, period: e.target.value })}
                className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
              </select>
            </label>
          </div>
        )}

        <label className="block">
          <span className="text-sm font-medium text-gray-700">Limit (₹)</span>
          <input
            type="number"
            inputMode="decimal"
            min="1"
            step="0.01"
            required
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            placeholder="e.g. 8000"
            className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium text-gray-700">
            Name <span className="font-normal text-gray-400">(optional)</span>
          </span>
          <input
            type="text"
            maxLength={80}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={form.category || "All expenses"}
            className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </label>

        <fieldset>
          <legend className="text-sm font-medium text-gray-700">Alert me at</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {THRESHOLD_OPTIONS.map((t) => {
              const on = form.alertThresholds.includes(t);
              return (
                <button
                  type="button"
                  key={t}
                  onClick={() => toggleThreshold(t)}
                  aria-pressed={on}
                  className={`px-3 py-1.5 rounded-full text-sm border transition ${
                    on
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "bg-white border-gray-300 text-gray-600 hover:border-indigo-400"
                  }`}
                >
                  {t}%
                </button>
              );
            })}
          </div>
        </fieldset>

        {duplicate && (
          <p className="text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
            You already have a {form.period} budget for {form.category || "all expenses"}. Edit that one
            instead.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-rose-700 bg-rose-50 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onCancel} className="px-4 py-2 rounded-xl text-sm text-gray-600 hover:bg-gray-100">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || duplicate}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 disabled:opacity-50"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {isEdit ? "Save changes" : "Create budget"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Suggestions({ existing, onCreate, onClose }) {
  const [state, setState] = useState({ loading: true, data: null, error: "" });

  useEffect(() => {
    api
      .suggestions()
      .then((res) => setState({ loading: false, data: res.data.data, error: "" }))
      .catch((err) =>
        setState({ loading: false, data: null, error: errorMessage(err, "Could not load suggestions.") }),
      );
  }, []);

  const hasMonthly = (category) => existing.some((b) => b.period === "monthly" && b.category === category);

  return (
    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 md:p-5">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-semibold text-gray-900">
          <Lightbulb className="w-5 h-5 text-indigo-600" /> Suggested monthly budgets
        </h3>
        <button onClick={onClose} aria-label="Hide suggestions" className="p-1.5 rounded-lg hover:bg-indigo-100">
          <X className="w-4 h-4 text-gray-500" />
        </button>
      </div>

      {state.loading && <p className="mt-3 text-sm text-gray-500">Analysing your spending…</p>}
      {state.error && <p className="mt-3 text-sm text-rose-700">{state.error}</p>}
      {state.data && state.data.monthsAnalyzed === 0 && (
        <p className="mt-3 text-sm text-gray-600">
          Not enough history yet. Suggestions use your last three complete months of expenses, so check back
          after your first full month.
        </p>
      )}
      {state.data && state.data.monthsAnalyzed > 0 && (
        <>
          <p className="mt-1 text-xs text-gray-500">
            Based on your average spending over the last {state.data.monthsAnalyzed} complete month
            {state.data.monthsAnalyzed === 1 ? "" : "s"}, rounded up to the nearest ₹100.
          </p>
          <ul className="mt-3 divide-y divide-indigo-100">
            {state.data.suggestions.map((s) => (
              <li key={s.category} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="text-sm font-medium text-gray-900">{s.category}</p>
                  <p className="text-xs text-gray-500">Average {formatINR(s.averageMonthly)}/month</p>
                </div>
                {hasMonthly(s.category) ? (
                  <span className="flex items-center gap-1 text-xs text-gray-500">
                    <CheckCircle2 className="w-4 h-4 text-green-500" /> Budget set
                  </span>
                ) : (
                  <button
                    onClick={() => onCreate({ category: s.category, period: "monthly", amount: s.suggestedAmount })}
                    className="text-sm font-medium text-indigo-700 hover:bg-indigo-100 px-3 py-1.5 rounded-lg"
                  >
                    Use {formatINR(s.suggestedAmount)}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

export default function Budgets() {
  const [budgets, setBudgets] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState(null); // null | {} (new) | budget
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null); // { type, text }

  const load = useCallback(async () => {
    try {
      const res = await api.list();
      setBudgets(res.data.data);
      setStatus("ready");
    } catch (err) {
      setLoadError(errorMessage(err, "Could not load budgets."));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const alerts = useMemo(
    () => budgets.filter((b) => b.progress && ["warning", "exceeded"].includes(b.progress.state)),
    [budgets],
  );

  const withBusy = async (budget, fn, successText) => {
    setBusyId(budget._id);
    try {
      await fn();
      await load();
      setNotice({ type: "success", text: successText });
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err, "Something went wrong.") });
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (b) =>
    withBusy(
      b,
      () => api.setStatus(b._id, b.status === "paused" ? "active" : "paused"),
      b.status === "paused" ? "Budget resumed" : "Budget paused",
    );

  const archive = (b) => {
    if (!window.confirm(`Archive the "${budgetTitle(b)}" budget? Your expenses are not affected.`)) return;
    withBusy(b, () => api.archive(b._id), "Budget archived");
  };

  const onSaved = async (text) => {
    setEditing(null);
    await load();
    setNotice({ type: "success", text });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">
            Budgets
          </h2>
          <p className="text-sm text-gray-500">Set spending limits and track them against your real expenses.</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            onClick={() => setShowSuggestions((v) => !v)}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100"
          >
            <Lightbulb className="w-4 h-4" /> Suggest
          </button>
          <button
            onClick={() => setEditing({})}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 shadow-sm"
          >
            <Plus className="w-4 h-4" /> <span className="whitespace-nowrap">New budget</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-xl px-4 py-2.5 text-sm ${
            notice.type === "error" ? "bg-rose-50 text-rose-700" : "bg-green-50 text-green-700"
          }`}
        >
          {notice.text}
        </div>
      )}

      {alerts.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-800">
            <p className="font-medium">
              {alerts.length} budget{alerts.length === 1 ? " needs" : "s need"} attention
            </p>
            <p>
              {alerts
                .map((b) => `${budgetTitle(b)} (${b.progress.percentUsed}%)`)
                .join(", ")}
            </p>
          </div>
        </div>
      )}

      {showSuggestions && (
        <Suggestions
          existing={budgets}
          onClose={() => setShowSuggestions(false)}
          onCreate={(prefill) => setEditing(prefill)}
        />
      )}

      {status === "loading" && (
        <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))]" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-60 rounded-2xl bg-gray-100 animate-pulse" />
          ))}
        </div>
      )}

      {status === "error" && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <p className="text-rose-700">{loadError}</p>
          <button
            onClick={() => {
              setStatus("loading");
              load();
            }}
            className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-rose-700 hover:underline"
          >
            <RefreshCw className="w-4 h-4" /> Try again
          </button>
        </div>
      )}

      {status === "ready" && budgets.length === 0 && (
        <div className="rounded-2xl border border-dashed border-gray-300 p-10 text-center">
          <div className="mx-auto w-14 h-14 rounded-full bg-indigo-50 flex items-center justify-center">
            <Target className="w-7 h-7 text-indigo-600" />
          </div>
          <h3 className="mt-4 font-semibold text-gray-900">No budgets yet</h3>
          <p className="mt-1 text-sm text-gray-500 max-w-sm mx-auto">
            Create a budget for a category like Food, or one overall limit, and see how much you have left each
            day.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <button
              onClick={() => setShowSuggestions(true)}
              className="px-4 py-2 rounded-xl text-sm font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100"
            >
              Suggest from my history
            </button>
            <button
              onClick={() => setEditing({})}
              className="px-4 py-2 rounded-xl text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700"
            >
              Create a budget
            </button>
          </div>
        </div>
      )}

      {status === "ready" && budgets.length > 0 && (
        <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
          {budgets.map((b) => (
            <BudgetCard
              key={b._id}
              budget={b}
              busy={busyId === b._id}
              onEdit={setEditing}
              onToggle={toggle}
              onArchive={archive}
            />
          ))}
        </div>
      )}

      {editing && (
        <BudgetForm
          initial={editing}
          existing={budgets}
          onCancel={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}
