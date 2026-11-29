import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { API_BASE, authHeaders } from "../lib/api";
import { FinanceContext } from "./finance-context";

/**
 * Single source of truth for the signed-in user's transactions and accounts.
 * Every page reads from here, so the dashboard, transaction list and income/expense
 * pages always show the same numbers, and a change made on one page appears on all.
 */

const ENDPOINT = { income: "income", expense: "expense" };

const normalize = (t, type) => ({
  id: t._id,
  type,
  description: t.description ?? "",
  amount: Number(t.amount) || 0,
  category: t.category || "Other",
  date: t.date,
  accountId: t.accountId ?? null,
  recurringRuleId: t.recurringRuleId ?? null,
  createdAt: t.createdAt,
});

// The list endpoints return a bare array; tolerate a { data: [] } envelope too.
const rows = (res) => (Array.isArray(res?.data) ? res.data : res?.data?.data ?? []);

const byDateDesc = (a, b) => new Date(b.date) - new Date(a.date) || new Date(b.createdAt ?? 0) - new Date(a.createdAt ?? 0);

export function FinanceProvider({ children }) {
  const [transactions, setTransactions] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [accountsTotal, setAccountsTotal] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const request = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++request.current; // ignore responses from superseded requests
    try {
      const headers = authHeaders();
      const [inc, exp, acc] = await Promise.all([
        axios.get(`${API_BASE}/income/get`, { headers }),
        axios.get(`${API_BASE}/expense/get`, { headers }),
        axios.get(`${API_BASE}/accounts`, { headers }).catch(() => null), // accounts are optional for the rest of the app
      ]);
      if (id !== request.current) return;
      const list = [
        ...rows(inc).map((t) => normalize(t, "income")),
        ...rows(exp).map((t) => normalize(t, "expense")),
      ].sort(byDateDesc);
      setTransactions(list);
      setAccounts(acc?.data?.data?.accounts ?? []);
      setAccountsTotal(acc?.data?.data?.total ?? null);
      setStatus("ready");
      setError("");
      setLastUpdated(new Date());
    } catch (err) {
      if (id !== request.current) return;
      setError(err?.response?.data?.message || "Couldn't load your transactions. Check your connection and try again.");
      setStatus((s) => (s === "ready" ? "ready" : "error"));
    }
  }, []);

  useEffect(() => {
    // refresh() only sets state after the network request settles, never synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

  const payload = (t) => ({
    description: t.description,
    amount: Number(t.amount),
    category: t.category,
    date: t.date,
    accountId: t.accountId || null,
  });

  const addTransaction = useCallback(
    async (t) => {
      await axios.post(`${API_BASE}/${ENDPOINT[t.type]}/add`, payload(t), { headers: authHeaders() });
      await refresh();
    },
    [refresh],
  );

  const updateTransaction = useCallback(
    async (id, t) => {
      await axios.put(`${API_BASE}/${ENDPOINT[t.type]}/update/${id}`, payload(t), { headers: authHeaders() });
      await refresh();
    },
    [refresh],
  );

  const deleteTransaction = useCallback(
    async (t) => {
      await axios.delete(`${API_BASE}/${ENDPOINT[t.type]}/delete/${t.id}`, { headers: authHeaders() });
      setTransactions((list) => list.filter((x) => x.id !== t.id));
      refresh();
    },
    [refresh],
  );

  /** Deletes several transactions (the API has no bulk endpoint). Returns how many failed. */
  const deleteMany = useCallback(
    async (items) => {
      const headers = authHeaders();
      let failed = 0;
      // Small batches so a large selection doesn't trip the API rate limiter.
      for (let i = 0; i < items.length; i += 5) {
        const results = await Promise.allSettled(
          items.slice(i, i + 5).map((t) => axios.delete(`${API_BASE}/${ENDPOINT[t.type]}/delete/${t.id}`, { headers })),
        );
        failed += results.filter((r) => r.status === "rejected").length;
      }
      await refresh();
      return failed;
    },
    [refresh],
  );

  const accountName = useMemo(() => {
    const map = new Map(accounts.map((a) => [a._id, a.name]));
    const fallback = accounts.find((a) => a.isDefault)?.name ?? null;
    // Transactions without an account belong to the default account (same rule as the API).
    return (id) => (id ? map.get(id) ?? "Archived account" : fallback);
  }, [accounts]);

  const value = useMemo(
    () => ({
      transactions,
      accounts,
      accountsTotal,
      accountName,
      status,
      error,
      lastUpdated,
      refresh,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      deleteMany,
    }),
    [transactions, accounts, accountsTotal, accountName, status, error, lastUpdated, refresh, addTransaction, updateTransaction, deleteTransaction, deleteMany],
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}
