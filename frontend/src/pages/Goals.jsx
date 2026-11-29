import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { CheckCircle2, Loader2, PiggyBank, Plus, Trash2, X } from "lucide-react";
import { API_BASE, authHeaders } from "../lib/api";
import { formatINR } from "../lib/format";

const api = {
  list: () => axios.get(`${API_BASE}/goals`, { headers: authHeaders() }),
  create: (b) => axios.post(`${API_BASE}/goals`, b, { headers: authHeaders() }),
  contribute: (id, b) => axios.post(`${API_BASE}/goals/${id}/contributions`, b, { headers: authHeaders() }),
  removeContribution: (id, cid) => axios.delete(`${API_BASE}/goals/${id}/contributions/${cid}`, { headers: authHeaders() }),
  remove: (id) => axios.delete(`${API_BASE}/goals/${id}`, { headers: authHeaders() }),
};
const errMsg = (e, f) => e?.response?.data?.message || f;
const fmtDate = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const PRIORITY = { 1: "High", 2: "Medium", 3: "Low" };
const input = "mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500";

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-gray-100"><X className="w-5 h-5 text-gray-500" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function NewGoal({ onClose, onSaved }) {
  const [f, setF] = useState({ name: "", targetAmount: "", targetDate: "", priority: 2 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.create({ name: f.name, targetAmount: Number(f.targetAmount), priority: Number(f.priority), targetDate: f.targetDate ? new Date(`${f.targetDate}T12:00:00`).toISOString() : null });
      onSaved("Goal created");
    } catch (err) { setError(errMsg(err, "Could not create the goal.")); }
    finally { setSaving(false); }
  };
  return (
    <Modal title="New savings goal" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block"><span className="text-sm font-medium text-gray-700">Name</span>
          <input required maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Emergency fund" className={input} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="text-sm font-medium text-gray-700">Target (₹)</span>
            <input required type="number" min="1" step="0.01" value={f.targetAmount} onChange={(e) => setF({ ...f, targetAmount: e.target.value })} className={input} />
          </label>
          <label className="block"><span className="text-sm font-medium text-gray-700">Priority</span>
            <select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} className={input}>
              {[1, 2, 3].map((p) => <option key={p} value={p}>{PRIORITY[p]}</option>)}
            </select>
          </label>
        </div>
        <label className="block"><span className="text-sm font-medium text-gray-700">Target date <span className="font-normal text-gray-400">(optional)</span></span>
          <input type="date" value={f.targetDate} onChange={(e) => setF({ ...f, targetDate: e.target.value })} className={input} />
        </label>
        {error && <p role="alert" className="text-sm text-rose-700 bg-rose-50 rounded-lg px-3 py-2">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button disabled={saving} className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 disabled:opacity-50">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}Create goal
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Contribute({ goal, onClose, onSaved }) {
  const [f, setF] = useState({ amount: "", date: new Date().toISOString().slice(0, 10), note: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.contribute(goal._id, { amount: Number(f.amount), note: f.note, date: new Date(`${f.date}T12:00:00`).toISOString() });
      onSaved("Contribution added");
    } catch (err) { setError(errMsg(err, "Could not add the contribution.")); }
    finally { setSaving(false); }
  };
  return (
    <Modal title={`Add to ${goal.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="text-sm font-medium text-gray-700">Amount (₹)</span>
            <input required type="number" min="0.01" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className={input} />
          </label>
          <label className="block"><span className="text-sm font-medium text-gray-700">Date</span>
            <input required type="date" max={new Date().toISOString().slice(0, 10)} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={input} />
          </label>
        </div>
        <label className="block"><span className="text-sm font-medium text-gray-700">Note <span className="font-normal text-gray-400">(optional)</span></span>
          <input maxLength={120} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className={input} />
        </label>
        {error && <p role="alert" className="text-sm text-rose-700 bg-rose-50 rounded-lg px-3 py-2">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button disabled={saving} className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 disabled:opacity-50">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}Add
          </button>
        </div>
      </form>
    </Modal>
  );
}

function GoalCard({ g, onContribute, onDelete, onRemoveContribution }) {
  const p = g.progress;
  const [showHistory, setShowHistory] = useState(false);
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-gray-900 truncate">{g.name}</h3>
          <p className="text-xs text-gray-500 mt-0.5">{PRIORITY[g.priority]} priority{g.targetDate && <> · by {fmtDate(g.targetDate)}</>}</p>
        </div>
        {p.achieved ? (
          <span className="flex items-center gap-1 text-xs font-medium rounded-full bg-green-50 text-green-700 px-2 py-1"><CheckCircle2 className="w-3.5 h-3.5" /> Achieved</span>
        ) : p.onTrack === false ? (
          <span className="text-xs font-medium rounded-full bg-amber-50 text-amber-700 px-2 py-1">Behind pace</span>
        ) : p.onTrack === true ? (
          <span className="text-xs font-medium rounded-full bg-indigo-50 text-indigo-700 px-2 py-1">On track</span>
        ) : null}
      </div>
      <div className="mt-4 flex items-baseline justify-between">
        <p className="text-xl font-bold text-gray-900">{formatINR(p.saved)}</p>
        <p className="text-sm text-gray-500">of {formatINR(g.targetAmount)}</p>
      </div>
      <div className="mt-2 h-2.5 rounded-full bg-gray-100 overflow-hidden" role="progressbar" aria-valuenow={Math.round(p.percent)} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${p.achieved ? "bg-green-500" : "bg-indigo-500"}`} style={{ width: `${p.percent}%` }} />
      </div>
      <div className="mt-3 space-y-1 text-sm text-gray-600">
        <p>{p.percent}% saved{!p.achieved && <> · {formatINR(p.remaining)} to go</>}</p>
        {p.requiredMonthly !== null && <p>Save about <span className="font-medium">{formatINR(p.requiredMonthly)}/month</span> to hit your date.</p>}
        {p.estimatedCompletion && <p className="text-gray-500">Estimate: at your recent pace ({formatINR(p.monthlyPace)}/month) you'll get there around {fmtDate(p.estimatedCompletion)}.</p>}
        {!p.achieved && !p.estimatedCompletion && p.contributionCount > 0 && <p className="text-xs text-gray-400">Add a couple more contributions over a few weeks to see a completion estimate.</p>}
      </div>
      <div className="mt-4 pt-3 border-t border-gray-100 flex flex-wrap items-center gap-1">
        <button onClick={() => onContribute(g)} className="flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg"><Plus className="w-4 h-4" /> Add money</button>
        {p.contributionCount > 0 && <button onClick={() => setShowHistory((v) => !v)} className="text-sm text-gray-600 hover:bg-gray-100 px-2.5 py-1.5 rounded-lg">{showHistory ? "Hide" : "History"} ({p.contributionCount})</button>}
        <button onClick={() => onDelete(g)} className="ml-auto flex items-center gap-1.5 text-sm text-gray-500 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg" aria-label={`Delete ${g.name}`}><Trash2 className="w-4 h-4" /></button>
      </div>
      {showHistory && (
        <ul className="mt-2 divide-y divide-gray-100 text-sm">
          {g.contributions.map((c) => (
            <li key={c._id} className="flex items-center justify-between py-2">
              <span className="text-gray-600">{fmtDate(c.date)}{c.note && <span className="text-gray-400"> · {c.note}</span>}</span>
              <span className="flex items-center gap-2"><span className="font-medium text-gray-900">{formatINR(c.amount)}</span>
                <button onClick={() => onRemoveContribution(g, c)} aria-label="Remove contribution" className="p-1 rounded hover:bg-rose-50 text-gray-400 hover:text-rose-600"><X className="w-3.5 h-3.5" /></button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Goals() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [contributing, setContributing] = useState(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.list();
      setData(res.data.data);
      setError("");
    } catch (e) {
      setError(errMsg(e, "Could not load goals."));
    }
  }, []);
  // Initial fetch; results are ignored if the page unmounts first.
  useEffect(() => {
    let active = true;
    api
      .list()
      .then((res) => active && setData(res.data.data))
      .catch((e) => active && setError(errMsg(e, "Could not load goals.")));
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(""), 3500); return () => clearTimeout(t); }, [notice]);

  const saved = async (text) => { setCreating(false); setContributing(null); await load(); setNotice(text); };
  const del = async (g) => {
    if (!window.confirm(`Delete the goal "${g.name}" and its contribution history?`)) return;
    try { await api.remove(g._id); await saved("Goal deleted"); } catch (e) { setNotice(errMsg(e, "Could not delete.")); }
  };
  const removeContribution = async (g, c) => {
    try { await api.removeContribution(g._id, c._id); await saved("Contribution removed"); } catch (e) { setNotice(errMsg(e, "Could not remove.")); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">Savings goals</h2>
          <p className="text-sm text-gray-500">Set targets, record what you put aside, and see when you'll get there.</p>
        </div>
        <button onClick={() => setCreating(true)} className="self-start sm:self-auto flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 shadow-sm">
          <Plus className="w-4 h-4" /> New goal
        </button>
      </div>
      {notice && <div role="status" className="rounded-xl bg-green-50 text-green-700 px-4 py-2.5 text-sm">{notice}</div>}
      {error && <div className="rounded-xl bg-rose-50 text-rose-700 px-4 py-3 text-sm">{error}</div>}
      {!data && !error && <div className="h-40 rounded-2xl bg-gray-100 animate-pulse" aria-busy="true" />}

      {data && data.goals.length > 0 && (
        <p className="text-sm text-gray-600">Saved across goals: <span className="font-semibold text-gray-900">{formatINR(data.summary.totalSaved)}</span> of {formatINR(data.summary.totalTarget)}</p>
      )}
      {data && data.goals.length === 0 && (
        <div className="rounded-2xl border border-dashed border-gray-300 p-10 text-center">
          <div className="mx-auto w-14 h-14 rounded-full bg-indigo-50 flex items-center justify-center"><PiggyBank className="w-7 h-7 text-indigo-600" /></div>
          <h3 className="mt-4 font-semibold text-gray-900">No goals yet</h3>
          <p className="mt-1 text-sm text-gray-500">An emergency fund, a laptop, a trip: set a target and track every rupee towards it.</p>
        </div>
      )}
      {data && data.goals.length > 0 && (
        <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
          {data.goals.map((g) => <GoalCard key={g._id} g={g} onContribute={setContributing} onDelete={del} onRemoveContribution={removeContribution} />)}
        </div>
      )}
      {creating && <NewGoal onClose={() => setCreating(false)} onSaved={saved} />}
      {contributing && <Contribute goal={contributing} onClose={() => setContributing(null)} onSaved={saved} />}
    </div>
  );
}
