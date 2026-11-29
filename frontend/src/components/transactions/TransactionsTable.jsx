import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, Pencil, Plus, Repeat, Search, SearchX, Trash2, X, Receipt } from "lucide-react";
import { Badge, Button, Card, ConfirmDialog, Dialog, EmptyState, ErrorState, Input, Menu, Select, Skeleton, cn } from "../ui";
import { Amount, CategoryAvatar, TransactionRow } from "./parts";
import { SORTS } from "./useTransactionFilters";
import { useFinance } from "../../context/finance-context";
import { useTransactionForm } from "./form-context";
import { RANGE_PRESETS, summarize, sumAmounts, toCSV } from "../../lib/finance";
import { errorMessage, formatDate, formatINR, formatSigned, localISODate } from "../../lib/format";

// ------------------------------------------------------------------ Toolbar

function Toolbar({ f, lockedType, categories, accounts }) {
  const { filters, setFilter, clearFilters, activeCount } = f;
  const [q, setQ] = useState(filters.q);
  const lastSent = useRef(filters.q);

  // Debounce typing into the URL; pick up outside changes (e.g. the top-bar search)
  useEffect(() => {
    if (filters.q !== lastSent.current) {
      lastSent.current = filters.q;
      setQ(filters.q); // eslint-disable-line react-hooks/set-state-in-effect
    }
  }, [filters.q]);
  useEffect(() => {
    if (q === lastSent.current) return undefined;
    const t = setTimeout(() => {
      lastSent.current = q;
      setFilter({ q });
    }, 250);
    return () => clearTimeout(t);
  }, [q, setFilter]);

  return (
    <div className="space-y-3 border-b border-line p-4">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <div className="relative col-span-2 min-w-[220px] sm:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, category or amount" aria-label="Search transactions" className="pl-9" />
        </div>
        {!lockedType && (
          <Select aria-label="Type" value={filters.type} onChange={(e) => setFilter({ type: e.target.value, category: "" })} className="sm:w-[158px]">
            <option value="all">All types</option>
            <option value="income">Income</option>
            <option value="expense">Expenses</option>
          </Select>
        )}
        <Select aria-label="Date range" value={filters.range} onChange={(e) => setFilter(e.target.value === "custom" ? { range: "custom", from: filters.from || localISODate(new Date(Date.now() - 29 * 864e5)), to: filters.to || localISODate() } : { range: e.target.value, from: "", to: "" })} className="sm:w-[158px]">
          {RANGE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
          <option value="custom">Custom range…</option>
        </Select>
        <Select aria-label="Category" value={filters.category} onChange={(e) => setFilter({ category: e.target.value })} className="sm:w-[158px]">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        {accounts.length > 1 && (
          <Select aria-label="Account" value={filters.account} onChange={(e) => setFilter({ account: e.target.value })} className="sm:w-[158px]">
            <option value="">All accounts</option>
            {accounts.map((a) => (
              <option key={a._id} value={a._id}>
                {a.name}
              </option>
            ))}
          </Select>
        )}
        <Select aria-label="Sort by" value={filters.sort} onChange={(e) => setFilter({ sort: e.target.value })} className="sm:w-[158px]">
          {Object.entries(SORTS).map(([k, s]) => (
            <option key={k} value={k}>
              {s.label}
            </option>
          ))}
        </Select>
        {activeCount > 0 && (
          <Button variant="ghost" size="md" icon={X} onClick={clearFilters} className="max-sm:col-span-2 max-sm:justify-center">
            Clear{activeCount > 1 ? ` (${activeCount})` : ""}
          </Button>
        )}
      </div>
      {filters.range === "custom" && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-3">
          <label className="flex items-center gap-2">
            From
            <Input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => setFilter({ from: e.target.value })} className="w-[160px]" />
          </label>
          <label className="flex items-center gap-2">
            to
            <Input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => setFilter({ to: e.target.value })} className="w-[160px]" />
          </label>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Detail drawer

function DetailDrawer({ t, onClose, accountName, onDelete }) {
  const { openForm } = useTransactionForm();
  return (
    <Dialog open={!!t} onClose={onClose} variant="drawer" title="Transaction details">
      {t && (
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <CategoryAvatar category={t.category} type={t.type} />
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink">{t.description || t.category}</p>
              <Badge tone={t.type === "income" ? "positive" : "neutral"}>{t.type === "income" ? "Income" : "Expense"}</Badge>
            </div>
          </div>
          <p className={cn("text-3xl font-bold tracking-tight tabular", t.type === "income" ? "text-positive" : "text-ink")}>{formatSigned(t.amount, t.type)}</p>
          <dl className="divide-y divide-line rounded-xl border border-line text-sm">
            {[
              ["Date", formatDate(t.date, { weekday: "short", day: "numeric", month: "long", year: "numeric" })],
              ["Category", t.category],
              ["Account", accountName(t.accountId) ?? "—"],
              ["Source", t.recurringRuleId ? "Recurring rule" : "Added manually or imported"],
              t.createdAt && ["Recorded", formatDate(t.createdAt, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })],
            ]
              .filter(Boolean)
              .map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-ink-3">{k}</dt>
                  <dd className="text-right font-medium text-ink">{v}</dd>
                </div>
              ))}
          </dl>
          {t.recurringRuleId && (
            <p className="flex gap-2 rounded-xl bg-info-soft px-3 py-2.5 text-[13px] text-info">
              <Repeat className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Created by a recurring rule. Editing it changes only this occurrence.
            </p>
          )}
          <div className="flex gap-2">
            <Button
              variant="secondary"
              icon={Pencil}
              className="flex-1 justify-center"
              onClick={() => {
                onClose();
                openForm({ transaction: t });
              }}
            >
              Edit
            </Button>
            <Button variant="danger-ghost" icon={Trash2} className="flex-1 justify-center border border-negative/30" onClick={() => onDelete([t])}>
              Delete
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

// ------------------------------------------------------------------ Export

async function exportRows(rows, format, accountName, label) {
  const columns = [
    { label: "Date", value: (t) => localISODate(new Date(t.date)) },
    { label: "Type", value: (t) => (t.type === "income" ? "Income" : "Expense") },
    { label: "Description", value: (t) => t.description },
    { label: "Category", value: (t) => t.category },
    { label: "Account", value: (t) => accountName(t.accountId) ?? "" },
    { label: "Amount (INR)", value: (t) => t.amount },
  ];
  const name = `paisapilot-${label}-${localISODate()}`;
  let blob;
  if (format === "csv") {
    blob = new Blob(["﻿" + toCSV(rows, columns)], { type: "text/csv;charset=utf-8" });
  } else {
    const XLSX = await import("xlsx"); // loaded only when someone exports
    const sheet = XLSX.utils.json_to_sheet(rows.map((r) => Object.fromEntries(columns.map((c) => [c.label, c.value(r)]))));
    sheet["!cols"] = [{ wch: 12 }, { wch: 9 }, { wch: 36 }, { wch: 16 }, { wch: 18 }, { wch: 14 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Transactions");
    blob = new Blob([XLSX.write(book, { type: "array", bookType: "xlsx" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: `${name}.${format}` });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ------------------------------------------------------------------ Table

function SortHeader({ label, field, sort, onSort, align = "left" }) {
  const active = sort.startsWith(field);
  const dir = active ? sort.split("-")[1] : null;
  return (
    <th scope="col" aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"} className={cn("px-3 py-2.5 font-semibold", align === "right" && "text-right")}>
      <button type="button" onClick={() => onSort(active && dir === "desc" ? `${field}-asc` : `${field}-desc`)} className={cn("inline-flex items-center gap-1 rounded uppercase tracking-wide hover:text-ink", align === "right" && "flex-row-reverse")}>
        {label}
        {active ? dir === "asc" ? <ArrowUp className="h-3.5 w-3.5" aria-hidden /> : <ArrowDown className="h-3.5 w-3.5" aria-hidden /> : <span className="w-3.5" />}
      </button>
    </th>
  );
}

const Checkbox = ({ checked, indeterminate, onChange, label }) => {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = !!indeterminate;
  }, [indeterminate]);
  return <input ref={ref} type="checkbox" checked={checked} onChange={onChange} aria-label={label} className="h-4 w-4 cursor-pointer rounded border-line-strong accent-[var(--color-brand)]" onClick={(e) => e.stopPropagation()} />;
};

/**
 * Searchable, filterable, sortable, paginated transaction table with bulk delete and export.
 * Pass the result of useTransactionFilters() as `f`.
 */
export default function TransactionsTable({ f, lockedType, exportLabel = "transactions" }) {
  const { status, error, refresh, accounts, accountName, deleteTransaction, deleteMany } = useFinance();
  const { openForm } = useTransactionForm();
  const { filters, setFilter, filtered, categories, activeCount, clearFilters } = f;
  const [selected, setSelected] = useState(() => new Set());
  const [detail, setDetail] = useState(null);
  const [toDelete, setToDelete] = useState(null);

  const size = [10, 20, 50, 100].includes(Number(filters.size)) ? Number(filters.size) : 20;
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const page = Math.min(Math.max(1, Number(filters.page) || 1), pages);
  const rows = filtered.slice((page - 1) * size, page * size);
  const totals = useMemo(() => summarize(filtered), [filtered]);

  // Drop selections that are no longer visible in the filtered set
  const visibleIds = useMemo(() => new Set(filtered.map((t) => t.id)), [filtered]);
  const selectedRows = filtered.filter((t) => selected.has(t.id));
  const pageAllSelected = rows.length > 0 && rows.every((t) => selected.has(t.id));
  const pageSomeSelected = rows.some((t) => selected.has(t.id));

  const toggle = (id) =>
    setSelected((s) => {
      const n = new Set([...s].filter((x) => visibleIds.has(x)));
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const togglePage = () =>
    setSelected((s) => {
      const n = new Set([...s].filter((x) => visibleIds.has(x)));
      rows.forEach((t) => (pageAllSelected ? n.delete(t.id) : n.add(t.id)));
      return n;
    });

  const confirmDelete = async () => {
    const items = toDelete;
    try {
      if (items.length === 1) {
        await deleteTransaction(items[0]);
        toast.success("Transaction deleted");
      } else {
        const failed = await deleteMany(items);
        if (failed) toast.error(`${items.length - failed} deleted, ${failed} couldn't be deleted. Try again.`);
        else toast.success(`${items.length} transactions deleted`);
      }
      setSelected(new Set());
      setDetail(null);
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't delete. Try again."));
    }
  };

  const doExport = async (format) => {
    if (!filtered.length) return toast.info("Nothing to export with the current filters.");
    try {
      await exportRows(filtered, format, accountName, exportLabel);
    } catch {
      toast.error("Export failed. Try again.");
    }
  };

  const loading = status === "loading";

  return (
    <Card className="overflow-hidden">
      <Toolbar f={f} lockedType={lockedType} categories={categories} accounts={accounts} />

      {/* Summary or bulk action bar */}
      <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/60 px-4 py-2">
        {selectedRows.length > 0 ? (
          <>
            <p className="text-sm font-semibold text-ink" aria-live="polite">
              {selectedRows.length} selected
              <button type="button" onClick={() => setSelected(new Set())} className="ml-3 text-[13px] font-medium text-ink-3 hover:text-ink">
                Clear selection
              </button>
            </p>
            <Button size="sm" variant="danger" icon={Trash2} onClick={() => setToDelete(selectedRows)}>
              Delete {selectedRows.length}
            </Button>
          </>
        ) : (
          <>
            <p className="text-[13px] text-ink-3" aria-live="polite">
              <span className="font-semibold text-ink">{filtered.length.toLocaleString("en-IN")}</span> transaction{filtered.length === 1 ? "" : "s"}
              {(!lockedType || lockedType === "income") && totals.income > 0 && (
                <>
                  {" · "}
                  <span className="font-semibold text-positive tabular">+{formatINR(totals.income)}</span>
                </>
              )}
              {(!lockedType || lockedType === "expense") && totals.expenses > 0 && (
                <>
                  {" · "}
                  <span className="font-semibold text-ink tabular">−{formatINR(totals.expenses)}</span>
                </>
              )}
            </p>
            <Menu
              label="Export"
              trigger={(props) => (
                <Button {...props} size="sm" variant="secondary" icon={Download}>
                  Export
                </Button>
              )}
              items={[
                { label: `CSV (${filtered.length} rows)`, icon: FileText, onSelect: () => doExport("csv") },
                { label: "Excel (.xlsx)", icon: FileSpreadsheet, onSelect: () => doExport("xlsx") },
              ]}
            />
          </>
        )}
      </div>

      {error && status !== "loading" && <ErrorState className="m-4" message={error} onRetry={refresh} />}

      {loading ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        activeCount > 0 ? (
          <EmptyState icon={SearchX} title="No matching transactions" description="Try a different search or clear the filters." action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>} />
        ) : (
          <EmptyState
            icon={Receipt}
            title={lockedType === "income" ? "No income recorded yet" : lockedType === "expense" ? "No expenses recorded yet" : "No transactions yet"}
            description="Add one manually, or import a bank statement from Scan & Import."
            action={
              <Button icon={Plus} onClick={() => openForm({ type: lockedType ?? "expense", lockType: !!lockedType })}>
                Add {lockedType === "income" ? "income" : lockedType === "expense" ? "expense" : "transaction"}
              </Button>
            }
          />
        )
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <caption className="sr-only">Transactions, page {page} of {pages}</caption>
              <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-3">
                <tr>
                  <th scope="col" className="w-10 py-2.5 pl-4 pr-1">
                    <Checkbox checked={pageAllSelected} indeterminate={!pageAllSelected && pageSomeSelected} onChange={togglePage} label="Select all on this page" />
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Description</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Category</th>
                  {accounts.length > 0 && <th scope="col" className="hidden px-3 py-2.5 font-semibold lg:table-cell">Account</th>}
                  <SortHeader label="Date" field="date" sort={filters.sort} onSort={(sort) => setFilter({ sort })} />
                  <SortHeader label="Amount" field="amount" sort={filters.sort} onSort={(sort) => setFilter({ sort })} align="right" />
                  <th scope="col" className="w-12 py-2.5 pr-4"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((t) => (
                  <tr key={t.id} onClick={() => setDetail(t)} className={cn("group cursor-pointer transition-colors hover:bg-surface-2/70", selected.has(t.id) && "bg-brand-soft/50")}>
                    <td className="py-2.5 pl-4 pr-1">
                      <Checkbox checked={selected.has(t.id)} onChange={() => toggle(t.id)} label={`Select ${t.description}`} />
                    </td>
                    <td className="max-w-[320px] px-3 py-2.5">
                      <div className="flex items-center gap-3">
                        <CategoryAvatar category={t.category} type={t.type} size="sm" />
                        <button type="button" onClick={(e) => { e.stopPropagation(); setDetail(t); }} className="min-w-0 truncate text-left font-medium text-ink hover:underline">
                          {t.description || t.category}
                        </button>
                        {t.recurringRuleId && <Repeat className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-label="Recurring" />}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={t.type === "income" ? "positive" : "neutral"}>{t.category}</Badge>
                    </td>
                    {accounts.length > 0 && <td className="hidden truncate px-3 py-2.5 text-ink-2 lg:table-cell">{accountName(t.accountId)}</td>}
                    <td className="whitespace-nowrap px-3 py-2.5 text-ink-2 tabular">{formatDate(t.date)}</td>
                    <td className="px-3 py-2.5 text-right">
                      <Amount value={t.amount} type={t.type} />
                    </td>
                    <td className="py-2.5 pr-4 text-right">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${t.description}`}
                        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                        onClick={(e) => {
                          e.stopPropagation();
                          openForm({ transaction: t });
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="divide-y divide-line px-2 md:hidden">
            {rows.map((t) => (
              <li key={t.id} className="flex items-center gap-1">
                <span className="pl-2">
                  <Checkbox checked={selected.has(t.id)} onChange={() => toggle(t.id)} label={`Select ${t.description}`} />
                </span>
                <div className="min-w-0 flex-1">
                  <TransactionRow t={t} accountName={accounts.length > 1 ? accountName(t.accountId) : null} onClick={() => setDetail(t)} />
                </div>
              </li>
            ))}
          </ul>

          {/* Pagination */}
          <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-ink-3">
            <div className="flex items-center gap-2">
              <span className="tabular">
                {(page - 1) * size + 1}–{Math.min(page * size, filtered.length)} of {filtered.length.toLocaleString("en-IN")}
              </span>
              <label className="hidden items-center gap-1.5 sm:flex">
                <span className="sr-only">Rows per page</span>
                <Select value={size} onChange={(e) => setFilter({ size: e.target.value })} className="h-8 w-auto py-0 text-[13px]">
                  {[10, 20, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      {n} / page
                    </option>
                  ))}
                </Select>
              </label>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" aria-label="Previous page" disabled={page <= 1} onClick={() => setFilter({ page: String(page - 1) })}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="px-2 font-medium text-ink tabular" aria-current="page">
                Page {page} of {pages}
              </span>
              <Button variant="ghost" size="icon-sm" aria-label="Next page" disabled={page >= pages} onClick={() => setFilter({ page: String(page + 1) })}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </nav>
        </>
      )}

      <DetailDrawer t={detail} onClose={() => setDetail(null)} accountName={accountName} onDelete={(items) => setToDelete(items)} />
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        title={toDelete?.length > 1 ? `Delete ${toDelete.length} transactions?` : "Delete this transaction?"}
        description={
          toDelete?.length > 1
            ? `This permanently removes ${toDelete.length} transactions totalling ${formatINR(sumAmounts(toDelete))}. This can't be undone.`
            : toDelete?.[0]
              ? `“${toDelete[0].description}” (${formatSigned(toDelete[0].amount, toDelete[0].type)}) will be permanently removed. This can't be undone.`
              : ""
        }
        confirmLabel={toDelete?.length > 1 ? `Delete ${toDelete.length}` : "Delete"}
      />
    </Card>
  );
}
