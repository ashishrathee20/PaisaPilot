import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Clock, Landmark, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { API_BASE, authHeaders } from "../lib/api";
import { formatINR } from "../lib/format";

const TYPE_LABEL = {
  cash: "Cash", bank: "Bank account", investment: "Investments", gold: "Gold", property: "Property", vehicle: "Vehicle",
  loan: "Loan", credit_card: "Credit card", other: "Other",
};
const ASSET_TYPES = ["bank", "cash", "investment", "gold", "property", "vehicle", "other"];
const LIABILITY_TYPES = ["loan", "credit_card", "other"];
const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#0ea5e9", "#a855f7", "#f43f5e", "#64748b"];
const input = "mt-1 w-full rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500";
const errMsg = (e, f) => e?.response?.data?.message || f;
const api = {
  get: () => axios.get(`${API_BASE}/networth`, { headers: authHeaders() }),
  create: (b) => axios.post(`${API_BASE}/networth/items`, b, { headers: authHeaders() }),
  update: (id, b) => axios.put(`${API_BASE}/networth/items/${id}`, b, { headers: authHeaders() }),
  remove: (id) => axios.delete(`${API_BASE}/networth/items/${id}`, { headers: authHeaders() }),
};
const ago = (days) => (days <= 0 ? "today" : days === 1 ? "yesterday" : days < 31 ? `${days} days ago` : `${Math.round(days / 30)} months ago`);
const compactINR = (v) => (Math.abs(v) >= 1e7 ? `₹${(v / 1e7).toFixed(1)}Cr` : Math.abs(v) >= 1e5 ? `₹${(v / 1e5).toFixed(1)}L` : `₹${Math.round(v / 1e3)}K`);

function ItemForm({ initial, onClose, onSaved }) {
  const isEdit = Boolean(initial?._id);
  const [f, setF] = useState(() => ({
    name: initial?.name ?? "",
    kind: initial?.kind ?? "asset",
    type: initial?.type ?? "bank",
    value: initial?.value ?? "",
    costBasis: initial?.costBasis ?? "",
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const types = f.kind === "asset" ? ASSET_TYPES : LIABILITY_TYPES;
  const showCost = f.kind === "asset" && ["investment", "gold"].includes(f.type);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const body = { name: f.name, type: f.type, value: Number(f.value), costBasis: showCost && f.costBasis !== "" ? Number(f.costBasis) : null };
      if (isEdit) await api.update(initial._id, body);
      else await api.create({ ...body, kind: f.kind });
      onSaved(isEdit ? "Updated" : "Added");
    } catch (err) {
      setError(errMsg(err, "Couldn't save."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 sm:p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">{isEdit ? `Update ${initial.name}` : "Add asset or liability"}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-gray-100"><X className="w-5 h-5 text-gray-500" /></button>
        </div>
        {!isEdit && (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-gray-100 p-1">
            {[["asset", "I own"], ["liability", "I owe"]].map(([k, l]) => (
              <button type="button" key={k} onClick={() => setF({ ...f, kind: k, type: k === "asset" ? "bank" : "loan" })}
                className={`rounded-lg py-2 text-sm font-medium ${f.kind === k ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>{l}</button>
            ))}
          </div>
        )}
        <label className="block text-xs font-medium text-gray-600">Name
          <input required maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={f.kind === "asset" ? "e.g. HDFC savings, Nifty 50 fund" : "e.g. Bike loan, HDFC credit card"} className={input} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-gray-600">Type
            <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className={input}>
              {types.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
            </select>
          </label>
          <label className="block text-xs font-medium text-gray-600">{f.kind === "asset" ? "Current value (₹)" : "Amount owed (₹)"}
            <input required type="number" min="0" step="0.01" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} className={input} />
          </label>
        </div>
        {showCost && (
          <label className="block text-xs font-medium text-gray-600">Total amount invested (₹) <span className="font-normal text-gray-400">· optional, for gain/loss</span>
            <input type="number" min="0" step="0.01" value={f.costBasis ?? ""} onChange={(e) => setF({ ...f, costBasis: e.target.value })} className={input} />
          </label>
        )}
        <p className="text-xs text-gray-500">Values are what you enter. PaisaPilot doesn't connect to banks or fetch market prices.</p>
        {error && <p role="alert" className="text-sm text-rose-700 bg-rose-50 rounded-lg px-3 py-2">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button disabled={saving} className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 disabled:opacity-50">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}{isEdit ? "Save" : "Add"}
          </button>
        </div>
      </form>
    </div>
  );
}

function ItemRow({ it, onEdit, onDelete }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3">
      <div className="min-w-0">
        <p className="font-medium text-gray-900 truncate">{it.name}</p>
        <p className="text-xs text-gray-500">
          {TYPE_LABEL[it.type]} · <span className={it.stale ? "text-amber-600" : ""}><Clock className="inline w-3 h-3 -mt-0.5" /> updated {ago(it.ageDays)}{it.stale && " (may be out of date)"}</span>
        </p>
      </div>
      <div className="flex items-center gap-3">
        <div className="text-right">
          <p className={`font-semibold ${it.kind === "liability" ? "text-rose-600" : "text-gray-900"}`}>{it.kind === "liability" ? "−" : ""}{formatINR(it.value)}</p>
          {it.gain !== null && (
            <p className={`text-xs ${it.gain >= 0 ? "text-green-600" : "text-rose-600"}`}>{it.gain >= 0 ? "+" : "−"}{formatINR(Math.abs(it.gain))} ({it.gainPercent}%)</p>
          )}
        </div>
        <button onClick={() => onEdit(it)} aria-label={`Update ${it.name}`} className="p-1.5 rounded-lg text-gray-500 hover:bg-indigo-50 hover:text-indigo-700"><Pencil className="w-4 h-4" /></button>
        <button onClick={() => onDelete(it)} aria-label={`Delete ${it.name}`} className="p-1.5 rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="w-4 h-4" /></button>
      </div>
    </li>
  );
}

export default function NetWorth() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get();
      setData(res.data.data);
      setError("");
    } catch (e) {
      setError(errMsg(e, "Couldn't load net worth."));
    }
  }, []);
  useEffect(() => {
    let active = true;
    api.get().then((res) => active && setData(res.data.data)).catch((e) => active && setError(errMsg(e, "Couldn't load net worth.")));
    return () => { active = false; };
  }, []);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(""), 3000); return () => clearTimeout(t); }, [notice]);

  const del = async (it) => {
    if (!window.confirm(`Delete "${it.name}"?`)) return;
    try { await api.remove(it._id); await load(); setNotice("Deleted"); } catch (e) { setNotice(errMsg(e, "Couldn't delete.")); }
  };

  const assets = data?.items.filter((i) => i.kind === "asset") ?? [];
  const liabilities = data?.items.filter((i) => i.kind === "liability") ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">Net worth</h2>
          <p className="text-sm text-gray-500">What you own minus what you owe, from values you enter.</p>
        </div>
        <button onClick={() => setEditing({})} className="self-start sm:self-auto flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 shadow-sm">
          <Plus className="w-4 h-4" /> Add
        </button>
      </div>
      {notice && <div role="status" className="rounded-xl bg-green-50 text-green-700 px-4 py-2.5 text-sm">{notice}</div>}
      {error && <div className="rounded-xl bg-rose-50 text-rose-700 px-4 py-3 text-sm">{error}</div>}
      {!data && !error && <div className="h-40 rounded-2xl bg-gray-100 animate-pulse" aria-busy="true" />}

      {data && data.items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-gray-300 p-10 text-center">
          <div className="mx-auto w-14 h-14 rounded-full bg-indigo-50 flex items-center justify-center"><Landmark className="w-7 h-7 text-indigo-600" /></div>
          <h3 className="mt-4 font-semibold text-gray-900">Track your net worth</h3>
          <p className="mt-1 text-sm text-gray-500">Add your bank balances, investments and gold, and any loans or card dues. Update values now and then to see your progress.</p>
        </div>
      )}

      {data && data.items.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-4"><p className="text-xs text-gray-500">Net worth</p><p className={`mt-1 text-2xl font-bold ${data.totals.net < 0 ? "text-rose-600" : "text-gray-900"}`}>{formatINR(data.totals.net)}</p></div>
            <div className="rounded-2xl border border-gray-200 bg-white p-4"><p className="text-xs text-gray-500">Assets</p><p className="mt-1 text-xl font-bold text-green-600">{formatINR(data.totals.assets)}</p></div>
            <div className="rounded-2xl border border-gray-200 bg-white p-4"><p className="text-xs text-gray-500">Liabilities</p><p className="mt-1 text-xl font-bold text-rose-600">{formatINR(data.totals.liabilities)}</p></div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-gray-200 bg-white p-5">
              <h3 className="mb-3 font-semibold text-gray-900">History</h3>
              {data.history.length < 2 ? (
                <p className="text-sm text-gray-500">A snapshot is saved each month you update values. The chart appears from your second month.</p>
              ) : (
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.history} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#6b7280" }} />
                      <YAxis tickFormatter={compactINR} tick={{ fontSize: 11, fill: "#6b7280" }} width={56} />
                      <Tooltip formatter={(v) => [formatINR(v), "Net worth"]} />
                      <Line type="monotone" dataKey="net" stroke="#6366f1" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
            <section className="rounded-2xl border border-gray-200 bg-white p-5">
              <h3 className="mb-3 font-semibold text-gray-900">Where your assets are</h3>
              <div className="flex h-3 overflow-hidden rounded-full bg-gray-100">
                {data.allocation.map((a, i) => <div key={a.type} style={{ width: `${a.percent}%`, background: COLORS[i % COLORS.length] }} title={`${TYPE_LABEL[a.type]} ${a.percent}%`} />)}
              </div>
              <ul className="mt-3 space-y-1.5 text-sm">
                {data.allocation.map((a, i) => (
                  <li key={a.type} className="flex justify-between">
                    <span className="flex items-center gap-2 text-gray-600"><span className="size-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{TYPE_LABEL[a.type]}</span>
                    <span className="text-gray-900">{formatINR(a.value)} <span className="text-gray-400">· {a.percent}%</span></span>
                  </li>
                ))}
              </ul>
              {data.investments && (
                <p className="mt-3 text-sm text-gray-600">
                  Investments: {formatINR(data.investments.currentValue)} on {formatINR(data.investments.invested)} invested ·{" "}
                  <span className={data.investments.gain >= 0 ? "text-green-600" : "text-rose-600"}>{data.investments.gain >= 0 ? "+" : "−"}{formatINR(Math.abs(data.investments.gain))} ({data.investments.gainPercent}%)</span>
                </p>
              )}
            </section>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {[["What you own", assets], ["What you owe", liabilities]].map(([title, list]) => (
              <section key={title} className="rounded-2xl border border-gray-200 bg-white p-5">
                <h3 className="font-semibold text-gray-900">{title}</h3>
                {list.length === 0 ? <p className="mt-2 text-sm text-gray-500">Nothing added.</p> : (
                  <ul className="divide-y divide-gray-100">{list.map((it) => <ItemRow key={it._id} it={it} onEdit={setEditing} onDelete={del} />)}</ul>
                )}
              </section>
            ))}
          </div>
        </>
      )}
      {editing && <ItemForm initial={editing} onClose={() => setEditing(null)} onSaved={async (t) => { setEditing(null); await load(); setNotice(t); }} />}
    </div>
  );
}
