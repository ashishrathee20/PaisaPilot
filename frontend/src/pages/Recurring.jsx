import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { CalendarClock, Loader2, Pause, Pencil, Play, Plus, Repeat, Trash2, X } from "lucide-react";
import { Dialog } from "../components/ui";
import { API_BASE, authHeaders } from "../lib/api";
import { formatINR, localISODate } from "../lib/format";

const EXPENSE_CATEGORIES = ["Housing", "Utilities", "Entertainment", "Food", "Transport", "Shopping", "Healthcare", "Other"];
const INCOME_CATEGORIES = ["Salary", "Freelance", "Investment", "Bonus", "Other"];
const FREQ_LABEL = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" };

const api = {
  list: () => axios.get(`${API_BASE}/recurring`, { headers: authHeaders() }),
  create: (b) => axios.post(`${API_BASE}/recurring`, b, { headers: authHeaders() }),
  update: (id, b) => axios.put(`${API_BASE}/recurring/${id}`, b, { headers: authHeaders() }),
  status: (id, status) => axios.patch(`${API_BASE}/recurring/${id}/status`, { status }, { headers: authHeaders() }),
};
const errMsg = (e, f) => e?.response?.data?.message || f;
const fmtDate = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const todayInput = () => localISODate();

function RuleForm({ initial, onCancel, onSaved }) {
  const isEdit = Boolean(initial?._id);
  const [f, setF] = useState(() => ({
    type: initial?.type ?? "expense",
    description: initial?.description ?? "",
    amount: initial?.amount ?? "",
    category: initial?.category ?? "Housing",
    frequency: initial?.frequency ?? "monthly",
    startDate: initial?.startDate ? initial.startDate.slice(0, 10) : todayInput(),
    endDate: initial?.endDate ? initial.endDate.slice(0, 10) : "",
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const cats = f.type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const endDate = f.endDate ? new Date(`${f.endDate}T12:00:00`).toISOString() : null;
      if (isEdit) {
        await api.update(initial._id, { description: f.description, amount: Number(f.amount), category: f.category, endDate });
      } else {
        await api.create({ ...f, amount: Number(f.amount), startDate: new Date(`${f.startDate}T12:00:00`).toISOString(), endDate });
      }
      onSaved(isEdit ? "Rule updated" : "Rule created. Any entries already due have been added.");
    } catch (err) {
      setError(errMsg(err, "Could not save the rule."));
    } finally {
      setSaving(false);
    }
  };

  const input = "mt-1.5 block w-full h-10 rounded-[10px] border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-3 hover:border-line-strong focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/20";
  return (
    <Dialog open onClose={onCancel} title={<>{isEdit ? "Edit recurring rule" : "New recurring rule"}</>}>
      <form onSubmit={submit} className="space-y-4">

        {!isEdit && (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-2 p-1">
            {["expense", "income"].map((t) => (
              <button type="button" key={t} onClick={() => setF({ ...f, type: t, category: t === "income" ? "Salary" : "Housing" })}
                className={`rounded-lg py-2 text-sm font-medium capitalize ${f.type === t ? "bg-white text-ink shadow-sm" : "text-ink-3"}`}>
                {t}
              </button>
            ))}
          </div>
        )}

        <label className="block"><span className="text-sm font-medium text-ink-2">Description</span>
          <input required maxLength={200} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="e.g. Rent, Netflix, Salary" className={input} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="text-sm font-medium text-ink-2">Amount (₹)</span>
            <input required type="number" min="0.01" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className={input} />
          </label>
          <label className="block"><span className="text-sm font-medium text-ink-2">Category</span>
            <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={input}>
              {cats.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        {!isEdit && (
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="text-sm font-medium text-ink-2">Repeats</span>
              <select value={f.frequency} onChange={(e) => setF({ ...f, frequency: e.target.value })} className={input}>
                {Object.entries(FREQ_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className="block"><span className="text-sm font-medium text-ink-2">Starts</span>
              <input required type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} className={input} />
            </label>
          </div>
        )}
        <label className="block"><span className="text-sm font-medium text-ink-2">Ends <span className="font-normal text-ink-3">(optional, e.g. last EMI)</span></span>
          <input type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} className={input} />
        </label>
        {!isEdit && (
          <p className="text-xs text-ink-3">Entries are added to your {f.type === "income" ? "income" : "expenses"} on each due date. They record the amount you expect; PaisaPilot isn't connected to your bank.</p>
        )}
        {error && <p role="alert" className="text-sm text-negative bg-negative-soft rounded-lg px-3 py-2">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="h-10 px-4 rounded-[10px] text-sm font-semibold border border-line bg-surface text-ink hover:bg-surface-2">Cancel</button>
          <button type="submit" disabled={saving} className="flex items-center gap-2 h-10 px-4 rounded-[10px] text-sm font-semibold bg-btn-primary text-btn-primary-ink hover:bg-btn-primary-hover shadow-sm disabled:opacity-50">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}{isEdit ? "Save" : "Create rule"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Recurring() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    try {
      setData((await api.list()).data.data);
      setError("");
    } catch (e) {
      setError(errMsg(e, "Could not load recurring rules."));
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(""), 4000); return () => clearTimeout(t); }, [notice]);

  const act = async (rule, status, text) => {
    if (status === "cancelled" && !window.confirm(`Stop "${rule.description}"? Entries already added stay in your history.`)) return;
    setBusy(rule._id);
    try { await api.status(rule._id, status); await load(); setNotice(text); }
    catch (e) { setNotice(errMsg(e, "Something went wrong.")); }
    finally { setBusy(null); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">Recurring</h1>
          <p className="text-sm text-ink-3">Salary, rent, subscriptions and EMIs, added automatically when due.</p>
        </div>
        <button onClick={() => setEditing({})} className="self-start sm:self-auto flex items-center gap-2 h-10 px-4 rounded-[10px] text-sm font-semibold bg-btn-primary text-btn-primary-ink hover:bg-btn-primary-hover shadow-sm shadow-sm">
          <Plus className="w-4 h-4" /> New rule
        </button>
      </div>

      {notice && <div role="status" className="rounded-xl bg-green-50 text-positive px-4 py-2.5 text-sm">{notice}</div>}
      {error && <div className="rounded-xl bg-rose-50 text-negative px-4 py-3 text-sm">{error}</div>}
      {!data && !error && <div className="h-40 rounded-2xl bg-surface-2 animate-pulse" aria-busy="true" />}

      {data && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              ["Monthly commitments", formatINR(data.summary.monthlyExpenses), "text-negative"],
              ["Recurring income / month", formatINR(data.summary.monthlyIncome), "text-positive"],
              ["Active rules", data.summary.activeCount, "text-ink"],
            ].map(([label, value, cls]) => (
              <div key={label} className="rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)] p-4">
                <p className="text-xs text-ink-3">{label}</p>
                <p className={`mt-1 text-xl font-bold ${cls}`}>{value}</p>
              </div>
            ))}
          </div>

          {data.rules.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong p-10 text-center">
              <div className="mx-auto w-14 h-14 rounded-full bg-indigo-50 flex items-center justify-center"><Repeat className="w-7 h-7 text-indigo-600" /></div>
              <h3 className="mt-4 font-semibold text-ink">No recurring rules yet</h3>
              <p className="mt-1 text-sm text-ink-3">Add rent, your salary or a subscription once, and PaisaPilot records it every period.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {data.rules.map((r) => (
                <li key={r._id} className="rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)] p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-ink truncate">{r.description}</h3>
                        <span className="text-xs rounded-full bg-surface-2 text-ink-2 px-2 py-0.5">{FREQ_LABEL[r.frequency]}</span>
                        {r.status !== "active" && (
                          <span className={`text-xs rounded-full px-2 py-0.5 ${r.status === "paused" ? "bg-amber-50 text-amber-700" : "bg-surface-2 text-ink-3"}`}>
                            {r.status === "paused" ? "Paused" : "Finished"}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-ink-3 mt-0.5">
                        {r.category} · {formatINR(r.monthlyEquivalent)}/month · {formatINR(r.yearlyEquivalent)}/year
                        {r.endDate && <> · ends {fmtDate(r.endDate)}</>}
                      </p>
                    </div>
                    <p className={`text-lg font-bold ${r.type === "income" ? "text-positive" : "text-negative"}`}>
                      {r.type === "income" ? "+" : "-"}{formatINR(r.amount)}
                    </p>
                  </div>
                  {r.upcoming.length > 0 && (
                    <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-2">
                      <CalendarClock className="w-4 h-4 text-indigo-500" /> Next:
                      {r.upcoming.map((d) => <span key={d} className="rounded-lg bg-indigo-50 text-indigo-700 px-2 py-0.5 text-xs">{fmtDate(d)}</span>)}
                    </p>
                  )}
                  <div className="mt-3 pt-3 border-t border-line flex flex-wrap gap-1">
                    <button disabled={busy === r._id} onClick={() => setEditing(r)} className="flex items-center gap-1.5 text-sm text-ink-2 hover:text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg"><Pencil className="w-4 h-4" /> Edit</button>
                    {r.status === "active" && <button disabled={busy === r._id} onClick={() => act(r, "paused", "Rule paused")} className="flex items-center gap-1.5 text-sm text-ink-2 hover:text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg"><Pause className="w-4 h-4" /> Pause</button>}
                    {r.status === "paused" && <button disabled={busy === r._id} onClick={() => act(r, "active", "Rule resumed; the paused period was skipped")} className="flex items-center gap-1.5 text-sm text-ink-2 hover:text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg"><Play className="w-4 h-4" /> Resume</button>}
                    <button disabled={busy === r._id} onClick={() => act(r, "cancelled", "Rule stopped")} className="flex items-center gap-1.5 text-sm text-ink-3 hover:text-negative hover:bg-rose-50 px-2.5 py-1.5 rounded-lg"><Trash2 className="w-4 h-4" /> Stop</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {editing && <RuleForm initial={editing} onCancel={() => setEditing(null)} onSaved={async (t) => { setEditing(null); await load(); setNotice(t); }} />}
    </div>
  );
}
