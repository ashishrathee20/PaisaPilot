import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ArrowRightLeft, Banknote, CreditCard, Landmark, Loader2, Plus, Star, Trash2, Wallet, X } from "lucide-react";
import { Dialog, Button } from "../components/ui";
import { API_BASE, authHeaders } from "../lib/api";
import { formatINR, localISODate } from "../lib/format";

const TYPE = {
  bank: ["Bank account", Landmark],
  cash: ["Cash", Banknote],
  credit_card: ["Credit card", CreditCard],
  wallet: ["Wallet / UPI", Wallet],
  other: ["Other", Wallet],
};
const input = "mt-1.5 block w-full h-10 rounded-[10px] border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-3 hover:border-line-strong focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/20";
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
    <Dialog open onClose={onClose} title={title}>
      <form onSubmit={onSubmit} className="space-y-4">
        {children}
        {error && <p role="alert" className="text-sm text-negative bg-negative-soft rounded-lg px-3 py-2">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>{submitLabel}</Button>
        </div>
      </form>
    </Dialog>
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
      <label className="block text-xs font-medium text-ink-2">Name
        <input required maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. SBI savings, Cash wallet, HDFC card" className={input} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-medium text-ink-2">Type
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className={input}>
            {Object.entries(TYPE).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="block text-xs font-medium text-ink-2">Opening balance (₹)
          <input type="number" step="0.01" value={f.openingBalance} onChange={(e) => setF({ ...f, openingBalance: e.target.value })} placeholder="0" className={input} />
        </label>
      </div>
      <p className="text-xs text-ink-3">Use a negative opening balance for amounts owed, like credit card dues.</p>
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
        <label className="block text-xs font-medium text-ink-2">From{select("fromAccountId")}</label>
        <label className="block text-xs font-medium text-ink-2">To{select("toAccountId")}</label>
        <label className="block text-xs font-medium text-ink-2">Amount (₹)
          <input required type="number" min="0.01" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className={input} />
        </label>
        <label className="block text-xs font-medium text-ink-2">Date
          <input required type="date" max={localISODate()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={input} />
        </label>
      </div>
      <label className="block text-xs font-medium text-ink-2">Note <span className="font-normal text-ink-3">(optional, e.g. ATM withdrawal)</span>
        <input maxLength={120} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className={input} />
      </label>
      <p className="text-xs text-ink-3">Transfers move money between your accounts. They don't count as income or spending.</p>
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
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">Accounts</h1>
          <p className="text-sm text-ink-3">Bank accounts, cash and cards, with transfers between them.</p>
        </div>
        <div className="flex gap-2 self-start sm:self-auto">
          <button onClick={() => setModal("transfer")} disabled={!data || data.accounts.length < 2} className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50" title={data?.accounts.length < 2 ? "Add a second account first" : ""}>
            <ArrowRightLeft className="w-4 h-4" /> Transfer
          </button>
          <button onClick={() => setModal("account")} className="flex items-center gap-2 h-10 px-4 rounded-[10px] text-sm font-semibold bg-btn-primary text-btn-primary-ink hover:bg-btn-primary-hover shadow-sm shadow-sm">
            <Plus className="w-4 h-4" /> Add account
          </button>
        </div>
      </div>
      {notice && <div role="status" className="rounded-xl bg-green-50 text-positive px-4 py-2.5 text-sm">{notice}</div>}
      {error && <div className="rounded-xl bg-rose-50 text-negative px-4 py-3 text-sm">{error}</div>}
      {!data && !error && <div className="h-40 rounded-2xl bg-surface-2 animate-pulse" aria-busy="true" />}

      {data && (
        <>
          <p className="text-sm text-ink-2">Total across accounts: <span className="font-semibold text-ink">{formatINR(data.total)}</span></p>
          <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))]">
            {data.accounts.map((a) => {
              const [label, Icon] = TYPE[a.type] ?? TYPE.other;
              return (
                <div key={a._id} className="rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Icon className="w-5 h-5" /></div>
                      <div className="min-w-0">
                        <p className="font-semibold text-ink truncate">{a.name}</p>
                        <p className="text-xs text-ink-3">{label}</p>
                      </div>
                    </div>
                    {a.isDefault && <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700"><Star className="w-3 h-3" /> Default</span>}
                  </div>
                  <p className={`mt-4 text-2xl font-bold ${a.balance < 0 ? "text-negative" : "text-ink"}`}>{formatINR(a.balance)}</p>
                  <p className="mt-1 text-xs text-ink-3">+{formatINR(a.income)} in · −{formatINR(a.expenses)} out{(a.transfersIn > 0 || a.transfersOut > 0) && <> · transfers +{formatINR(a.transfersIn)} / −{formatINR(a.transfersOut)}</>}</p>
                  {a.isDefault && <p className="mt-2 text-xs text-ink-3">Transactions without an account are counted here.</p>}
                  {!a.isDefault && (
                    <div className="mt-3 pt-3 border-t border-line flex gap-1">
                      <button onClick={() => act(() => api.makeDefault(a._id), `${a.name} is now the default`)} className="flex items-center gap-1.5 text-sm text-ink-2 hover:text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg"><Star className="w-4 h-4" /> Make default</button>
                      <button onClick={() => window.confirm(`Archive "${a.name}"? Its history is kept.`) && act(() => api.archive(a._id), "Account archived")} className="ml-auto flex items-center gap-1.5 text-sm text-ink-3 hover:text-negative hover:bg-rose-50 px-2.5 py-1.5 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <section className="rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)] p-5">
            <h3 className="font-semibold text-ink">Recent transfers</h3>
            {transfers.length === 0 ? (
              <p className="mt-2 text-sm text-ink-3">No transfers yet. Use Transfer for things like ATM withdrawals or paying a credit card bill from your bank.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line text-sm">
                {transfers.map((t) => (
                  <li key={t._id} className="flex items-center justify-between gap-2 py-2.5">
                    <span className="text-ink-2 min-w-0 truncate">{fmtDate(t.date)} · {name(t.fromAccountId)} → {name(t.toAccountId)}{t.note && <span className="text-ink-3"> · {t.note}</span>}</span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span className="font-medium text-ink">{formatINR(t.amount)}</span>
                      <button onClick={() => act(() => api.removeTransfer(t._id), "Transfer deleted")} aria-label="Delete transfer" className="p-1 rounded text-ink-3 hover:bg-rose-50 hover:text-negative"><X className="w-4 h-4" /></button>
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
