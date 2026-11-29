import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ArrowRightLeft, Banknote, CreditCard, Landmark, Loader2, Plus, Star, Trash2, Wallet, X } from "lucide-react";
import { API_BASE, authHeaders } from "../lib/api";
import { formatINR, localISODate } from "../lib/format";

const TYPE = {
  bank: ["Bank account", Landmark],
  cash: ["Cash", Banknote],
  credit_card: ["Credit card", CreditCard],
  wallet: ["Wallet / UPI", Wallet],
  other: ["Other", Wallet],
};
const input = "mt-1 w-full rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500";
const errMsg = (e, f) => e?.response?.data?.message || f;
const fmtDate = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const api = {
  list: () => axios.get(`${API_BASE}/accounts`, { headers: authHeaders() }),
  transfers: () => axios.get(`${API_BASE}/accounts/transfers`, { headers: authHeaders() }),
  create: (b) => axios.post(`${API_BASE}/accounts`, b, { headers: authHeaders() }),
  makeDefault: (id) => axios.patch(`${API_BASE}/accounts/${id}/default`, {}, { headers: authHeaders() }),
  archive: (id) => axios.delete(`${API_BASE}/accounts/${id}`, { headers: authHeaders() }),
  transfer: (b) => axios.post(`${API_BASE}/accounts/transfers`, b, { headers: authHeaders() }),
  removeTransfer: (id) => axios.delete(`${API_BASE}/accounts/transfers/${id}`, { headers: authHeaders() }),
};

function Modal({ title, onClose, onSubmit, saving, error, submitLabel, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 sm:p-4" onClick={onClose}>
      <form onSubmit={onSubmit} onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-gray-100"><X className="w-5 h-5 text-gray-500" /></button>
        </div>
        {children}
        {error && <p role="alert" className="text-sm text-rose-700 bg-rose-50 rounded-lg px-3 py-2">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button disabled={saving} className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 disabled:opacity-50">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}{submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

function NewAccount({ onClose, onSaved }) {
  const [f, setF] = useState({ name: "", type: "bank", openingBalance: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.create({ ...f, openingBalance: f.openingBalance === "" ? 0 : Number(f.openingBalance) });
      onSaved("Account added");
    } catch (err) { setError(errMsg(err, "Couldn't add the account.")); }
    finally { setSaving(false); }
  };
  return (
    <Modal title="Add account" onClose={onClose} onSubmit={submit} saving={saving} error={error} submitLabel="Add account">
      <label className="block text-xs font-medium text-gray-600">Name
        <input required maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. SBI savings, Cash wallet, HDFC card" className={input} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-medium text-gray-600">Type
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className={input}>
            {Object.entries(TYPE).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="block text-xs font-medium text-gray-600">Opening balance (₹)
          <input type="number" step="0.01" value={f.openingBalance} onChange={(e) => setF({ ...f, openingBalance: e.target.value })} placeholder="0" className={input} />
        </label>
      </div>
      <p className="text-xs text-gray-500">Use a negative opening balance for amounts owed, like credit card dues.</p>
    </Modal>
  );
}

function NewTransfer({ accounts, onClose, onSaved }) {
  const [f, setF] = useState({ fromAccountId: accounts[0]?._id ?? "", toAccountId: accounts[1]?._id ?? "", amount: "", date: localISODate(), note: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.transfer({ ...f, amount: Number(f.amount), date: new Date(`${f.date}T12:00:00`).toISOString() });
      onSaved("Transfer recorded");
    } catch (err) { setError(errMsg(err, "Couldn't record the transfer.")); }
    finally { setSaving(false); }
  };
  const select = (key) => (
    <select value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} className={input}>
      {accounts.map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
    </select>
  );
  return (
    <Modal title="Move money" onClose={onClose} onSubmit={submit} saving={saving} error={error} submitLabel="Record transfer">
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-medium text-gray-600">From{select("fromAccountId")}</label>
        <label className="block text-xs font-medium text-gray-600">To{select("toAccountId")}</label>
        <label className="block text-xs font-medium text-gray-600">Amount (₹)
          <input required type="number" min="0.01" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className={input} />
        </label>
        <label className="block text-xs font-medium text-gray-600">Date
          <input required type="date" max={localISODate()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={input} />
        </label>
      </div>
      <label className="block text-xs font-medium text-gray-600">Note <span className="font-normal text-gray-400">(optional, e.g. ATM withdrawal)</span>
        <input maxLength={120} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className={input} />
      </label>
      <p className="text-xs text-gray-500">Transfers move money between your accounts. They don't count as income or spending.</p>
    </Modal>
  );
}

export default function Accounts() {
  const [data, setData] = useState(null);
  const [transfers, setTransfers] = useState([]);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null); // "account" | "transfer"
  const [notice, setNotice] = useState("");

  const fetchAll = () => Promise.all([api.list(), api.transfers()]);
  const load = useCallback(async () => {
    try {
      const [a, t] = await fetchAll();
      setData(a.data.data);
      setTransfers(t.data.data);
      setError("");
    } catch (e) {
      setError(errMsg(e, "Couldn't load accounts."));
    }
  }, []);
  useEffect(() => {
    let active = true;
    fetchAll()
      .then(([a, t]) => { if (active) { setData(a.data.data); setTransfers(t.data.data); } })
      .catch((e) => active && setError(errMsg(e, "Couldn't load accounts.")));
    return () => { active = false; };
  }, []);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(""), 3000); return () => clearTimeout(t); }, [notice]);

  const act = async (fn, text) => {
    try { await fn(); await load(); setNotice(text); } catch (e) { setNotice(errMsg(e, "Something went wrong.")); }
  };
  const name = (id) => data?.accounts.find((a) => a._id === id)?.name ?? "Archived account";

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">Accounts</h2>
          <p className="text-sm text-gray-500">Bank accounts, cash and cards, with transfers between them.</p>
        </div>
        <div className="flex gap-2 self-start sm:self-auto">
          <button onClick={() => setModal("transfer")} disabled={!data || data.accounts.length < 2} className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50" title={data?.accounts.length < 2 ? "Add a second account first" : ""}>
            <ArrowRightLeft className="w-4 h-4" /> Transfer
          </button>
          <button onClick={() => setModal("account")} className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 shadow-sm">
            <Plus className="w-4 h-4" /> Add account
          </button>
        </div>
      </div>
      {notice && <div role="status" className="rounded-xl bg-green-50 text-green-700 px-4 py-2.5 text-sm">{notice}</div>}
      {error && <div className="rounded-xl bg-rose-50 text-rose-700 px-4 py-3 text-sm">{error}</div>}
      {!data && !error && <div className="h-40 rounded-2xl bg-gray-100 animate-pulse" aria-busy="true" />}

      {data && (
        <>
          <p className="text-sm text-gray-600">Total across accounts: <span className="font-semibold text-gray-900">{formatINR(data.total)}</span></p>
          <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))]">
            {data.accounts.map((a) => {
              const [label, Icon] = TYPE[a.type] ?? TYPE.other;
              return (
                <div key={a._id} className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Icon className="w-5 h-5" /></div>
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900 truncate">{a.name}</p>
                        <p className="text-xs text-gray-500">{label}</p>
                      </div>
                    </div>
                    {a.isDefault && <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700"><Star className="w-3 h-3" /> Default</span>}
                  </div>
                  <p className={`mt-4 text-2xl font-bold ${a.balance < 0 ? "text-rose-600" : "text-gray-900"}`}>{formatINR(a.balance)}</p>
                  <p className="mt-1 text-xs text-gray-500">+{formatINR(a.income)} in · −{formatINR(a.expenses)} out{(a.transfersIn > 0 || a.transfersOut > 0) && <> · transfers +{formatINR(a.transfersIn)} / −{formatINR(a.transfersOut)}</>}</p>
                  {a.isDefault && <p className="mt-2 text-xs text-gray-400">Transactions without an account are counted here.</p>}
                  {!a.isDefault && (
                    <div className="mt-3 pt-3 border-t border-gray-100 flex gap-1">
                      <button onClick={() => act(() => api.makeDefault(a._id), `${a.name} is now the default`)} className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg"><Star className="w-4 h-4" /> Make default</button>
                      <button onClick={() => window.confirm(`Archive "${a.name}"? Its history is kept.`) && act(() => api.archive(a._id), "Account archived")} className="ml-auto flex items-center gap-1.5 text-sm text-gray-500 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <section className="rounded-2xl border border-gray-200 bg-white p-5">
            <h3 className="font-semibold text-gray-900">Recent transfers</h3>
            {transfers.length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">No transfers yet. Use Transfer for things like ATM withdrawals or paying a credit card bill from your bank.</p>
            ) : (
              <ul className="mt-2 divide-y divide-gray-100 text-sm">
                {transfers.map((t) => (
                  <li key={t._id} className="flex items-center justify-between gap-2 py-2.5">
                    <span className="text-gray-600 min-w-0 truncate">{fmtDate(t.date)} · {name(t.fromAccountId)} → {name(t.toAccountId)}{t.note && <span className="text-gray-400"> · {t.note}</span>}</span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span className="font-medium text-gray-900">{formatINR(t.amount)}</span>
                      <button onClick={() => act(() => api.removeTransfer(t._id), "Transfer deleted")} aria-label="Delete transfer" className="p-1 rounded text-gray-400 hover:bg-rose-50 hover:text-rose-600"><X className="w-4 h-4" /></button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      {modal === "account" && <NewAccount onClose={() => setModal(null)} onSaved={async (t) => { setModal(null); await load(); setNotice(t); }} />}
      {modal === "transfer" && data && <NewTransfer accounts={data.accounts} onClose={() => setModal(null)} onSaved={async (t) => { setModal(null); await load(); setNotice(t); }} />}
    </div>
  );
}
