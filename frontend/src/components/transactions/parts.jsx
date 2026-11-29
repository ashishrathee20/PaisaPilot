import React from "react";
import { Repeat } from "lucide-react";
import { cn } from "../ui";
import { categoryIcon } from "../../lib/categories";
import { formatDate, formatSigned } from "../../lib/format";

export function CategoryAvatar({ category, type, size = "md" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-[10px]",
        size === "sm" ? "h-8 w-8" : "h-10 w-10",
        type === "income" ? "bg-positive-soft text-positive" : "bg-surface-2 text-ink-2",
      )}
    >
      {React.createElement(categoryIcon(category, type), { className: size === "sm" ? "h-4 w-4" : "h-[18px] w-[18px]" })}
    </span>
  );
}

export function Amount({ value, type, className }) {
  return <span className={cn("tabular font-semibold whitespace-nowrap", type === "income" ? "text-positive" : "text-ink", className)}>{formatSigned(value, type)}</span>;
}

/** Compact transaction row used on the dashboard and in mobile lists. */
export function TransactionRow({ t, accountName, onClick, trailing }) {
  const content = (
    <>
      <CategoryAvatar category={t.category} type={t.type} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-medium text-ink">
          <span className="truncate">{t.description || t.category}</span>
          {t.recurringRuleId && <Repeat className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-label="Recurring" />}
        </p>
        <p className="truncate text-xs text-ink-3">
          {t.category} · {formatDate(t.date, { day: "numeric", month: "short" })}
          {accountName ? ` · ${accountName}` : ""}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Amount value={t.amount} type={t.type} className="text-sm" />
        {trailing}
      </div>
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-surface-2">
      {content}
    </button>
  ) : (
    <div className="flex items-center gap-3 px-2 py-2.5">{content}</div>
  );
}
