import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useFinance } from "../../context/finance-context";
import { customRange, inRange, resolveRange } from "../../lib/finance";

export const SORTS = {
  "date-desc": { label: "Newest first", fn: (a, b) => new Date(b.date) - new Date(a.date) },
  "date-asc": { label: "Oldest first", fn: (a, b) => new Date(a.date) - new Date(b.date) },
  "amount-desc": { label: "Highest amount", fn: (a, b) => b.amount - a.amount },
  "amount-asc": { label: "Lowest amount", fn: (a, b) => a.amount - b.amount },
};

const DEFAULTS = { q: "", type: "all", category: "", account: "", range: "all", from: "", to: "", sort: "date-desc", page: "1", size: "20" };

/**
 * Transaction filters stored in the URL (?q=&type=&category=&range=...), so a filtered
 * view can be bookmarked, shared, and survives a reload or the back button.
 * `lockedType` pins the type for the Income and Expenses pages.
 */
export function useTransactionFilters({ lockedType, defaultRange = "all" } = {}) {
  const { transactions, accounts } = useFinance();
  const [params, setParams] = useSearchParams();

  const filters = useMemo(() => {
    const f = { ...DEFAULTS, range: defaultRange };
    for (const k of Object.keys(DEFAULTS)) if (params.has(k)) f[k] = params.get(k);
    if (lockedType) f.type = lockedType;
    if (!SORTS[f.sort]) f.sort = "date-desc";
    return f;
  }, [params, lockedType, defaultRange]);

  const setFilter = useCallback(
    (changes) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(changes)) {
            const def = k === "range" ? defaultRange : DEFAULTS[k];
            if (v === "" || v === def || v == null) next.delete(k);
            else next.set(k, v);
          }
          if (!("page" in changes)) next.delete("page"); // any filter change returns to page 1
          return next;
        },
        { replace: true },
      );
    },
    [setParams, defaultRange],
  );

  const clearFilters = useCallback(() => setParams({}, { replace: true }), [setParams]);

  const range = useMemo(() => {
    if (filters.range === "custom" && filters.from && filters.to) return customRange(filters.from, filters.to);
    if (filters.range === "all" || filters.range === "custom") return null;
    return resolveRange(filters.range);
  }, [filters.range, filters.from, filters.to]);

  const defaultAccountId = accounts.find((a) => a.isDefault)?._id ?? null;

  const filtered = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    const amountQuery = q.replace(/[₹,\s]/g, "");
    return transactions
      .filter((t) => {
        if (filters.type !== "all" && t.type !== filters.type) return false;
        if (filters.category && t.category !== filters.category) return false;
        if (filters.account && (t.accountId ?? defaultAccountId) !== filters.account) return false;
        if (range && !inRange(t, range)) return false;
        if (q) {
          const hay = `${t.description} ${t.category}`.toLowerCase();
          const amountMatch = /^\d+(\.\d+)?$/.test(amountQuery) && String(t.amount).startsWith(amountQuery);
          if (!hay.includes(q) && !amountMatch) return false;
        }
        return true;
      })
      .sort(SORTS[filters.sort].fn);
  }, [transactions, filters, range, defaultAccountId]);

  // Categories present in the data (for this type), so imported categories are filterable too
  const categories = useMemo(() => {
    const set = new Set(transactions.filter((t) => filters.type === "all" || t.type === filters.type).map((t) => t.category));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [transactions, filters.type]);

  const activeCount = ["q", "category", "account"].filter((k) => filters[k]).length + (filters.range !== defaultRange ? 1 : 0) + (!lockedType && filters.type !== "all" ? 1 : 0);

  return { filters, setFilter, clearFilters, filtered, range, categories, activeCount };
}
