import React, { useEffect, useId, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "./tokens";
import { formatINR } from "../../lib/format";

// ------------------------------------------------------------------ Chart theme

/** Recharts tooltip content that follows the theme and formats rupees. */
export function ChartTooltip({ active, payload, label, labelFormatter, valueFormatter = formatINR }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[150px] rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-[var(--shadow-pop)]">
      {label !== undefined && <p className="mb-1.5 font-semibold text-ink">{labelFormatter ? labelFormatter(label, payload) : label}</p>}
      <ul className="space-y-1">
        {payload.map((p) => (
          <li key={p.dataKey ?? p.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-ink-3">
              <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.payload?.fill }} />
              {p.name}
            </span>
            <span className="tabular font-semibold text-ink">{valueFormatter(Array.isArray(p.value) ? p.value[1] : p.value, p)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------------ Sparkline

/** Tiny decorative trend line (plain SVG, no chart library) with an accessible summary. */
export function Sparkline({ values, color = "var(--color-brand)", className, label }) {
  const id = useId();
  if (!values || values.length < 2) return null;
  const w = 100;
  const h = 32;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 2 - ((v - min) / span) * (h - 4)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={cn("h-8 w-full overflow-visible", className)} role="img" aria-label={label}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

// ------------------------------------------------------------------ Delta / StatCard

/**
 * Change indicator. `goodWhen` says which direction is good news: spending going up is
 * shown in red, income going up in green. `null` renders an honest "no comparison".
 */
export function Delta({ value, goodWhen = "up", suffix = "%", unit, className }) {
  if (value === null || value === undefined) return <span className={cn("text-xs text-ink-3", className)}>No earlier data</span>;
  const flat = Math.abs(value) < 0.05;
  const up = value > 0;
  const good = flat ? null : goodWhen === "up" ? up : !up;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-semibold tabular",
        good === null ? "bg-surface-2 text-ink-3" : good ? "bg-positive-soft text-positive" : "bg-negative-soft text-negative",
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only">{flat ? "No change" : up ? "Up" : "Down"}</span>
      {Math.abs(value).toFixed(Math.abs(value) >= 10 || Number.isInteger(value) ? 0 : 1)}
      {unit ?? suffix}
    </span>
  );
}

export function StatCard({ label, value, icon: Icon, delta, deltaGoodWhen, deltaUnit, caption, compareCaption, spark, sparkColor, loading, tone }) {
  const hasDelta = typeof delta === "number";
  return (
    <div className="flex min-w-0 flex-col rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-ink-3">{label}</p>
        {Icon && (
          <span
            className={cn(
              "grid h-8 w-8 place-items-center rounded-lg",
              tone === "positive" ? "bg-positive-soft text-positive" : tone === "negative" ? "bg-negative-soft text-negative" : tone === "brand" ? "bg-brand-soft text-brand-ink" : "bg-surface-2 text-ink-2",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        )}
      </div>
      {loading ? (
        <div className="mt-3 h-8 w-32 animate-[shimmer_1.4s_ease-in-out_infinite] rounded-lg bg-surface-3" />
      ) : (
        <p className="mt-2 truncate text-[26px] font-bold leading-tight tracking-tight text-ink tabular">{value}</p>
      )}
      <div className="mt-2 flex min-h-[22px] flex-wrap items-center gap-x-2 gap-y-1">
        {hasDelta && !loading && <Delta value={delta} goodWhen={deltaGoodWhen} unit={deltaUnit} />}
        {hasDelta && compareCaption ? <span className="text-xs text-ink-3">{compareCaption}</span> : caption && <span className="text-xs text-ink-3">{caption}</span>}
      </div>
      {spark && !loading && <div className="mt-3">{<Sparkline values={spark} color={sparkColor} label={`${label} trend`} />}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ Dropdown menu

/**
 * Accessible dropdown: Escape and outside click close it, arrow keys move through items,
 * focus returns to the trigger. `items` = [{ label, icon, onSelect, danger }].
 */
export function Menu({ trigger, items, align = "end", label }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const btn = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => !wrap.current?.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    wrap.current?.querySelector('[role="menuitem"]')?.focus();
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const onKeyDown = (e) => {
    const els = [...(wrap.current?.querySelectorAll('[role="menuitem"]') ?? [])];
    const i = els.indexOf(document.activeElement);
    if (e.key === "Escape") {
      setOpen(false);
      btn.current?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      els[(i + (e.key === "ArrowDown" ? 1 : els.length - 1)) % els.length]?.focus();
    }
  };

  return (
    <div ref={wrap} className="relative" onKeyDown={onKeyDown}>
      {trigger({ ref: btn, onClick: () => setOpen((o) => !o), "aria-haspopup": "menu", "aria-expanded": open, "aria-label": label })}
      {open && (
        <div
          role="menu"
          className={cn(
            "absolute z-40 mt-1.5 min-w-[190px] animate-[pop-in_160ms_ease-out] rounded-xl border border-line bg-surface p-1 shadow-[var(--shadow-pop)]",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {items.filter(Boolean).map((it) =>
            it.separator ? (
              <div key={it.key} role="separator" className="my-1 h-px bg-line" />
            ) : (
              <button
                key={it.label}
                role="menuitem"
                type="button"
                onClick={() => {
                  setOpen(false);
                  it.onSelect();
                }}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm focus:outline-none",
                  it.danger ? "text-negative hover:bg-negative-soft focus:bg-negative-soft" : "text-ink-2 hover:bg-surface-2 hover:text-ink focus:bg-surface-2",
                )}
              >
                {it.icon && <it.icon className="h-4 w-4" aria-hidden />}
                {it.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
