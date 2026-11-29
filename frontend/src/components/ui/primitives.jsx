import React, { forwardRef, useId } from "react";
import { Loader2 } from "lucide-react";
import { cn, inputClass } from "./tokens";


// ------------------------------------------------------------------ Button

const BUTTON_VARIANTS = {
  primary: "bg-btn-primary text-btn-primary-ink hover:bg-btn-primary-hover shadow-sm",
  accent: "bg-brand text-white hover:brightness-110 shadow-sm dark:text-[#04261b]",
  secondary: "bg-surface text-ink border border-line hover:bg-surface-2 hover:border-line-strong shadow-sm",
  ghost: "text-ink-2 hover:bg-surface-2 hover:text-ink",
  danger: "bg-negative text-white hover:brightness-110 shadow-sm dark:text-[#2a0a0e]",
  "danger-ghost": "text-negative hover:bg-negative-soft",
};
const BUTTON_SIZES = {
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-[10px]",
  lg: "h-11 px-5 text-[15px] gap-2 rounded-xl",
  icon: "h-9 w-9 rounded-[10px] justify-center",
  "icon-sm": "h-8 w-8 rounded-lg justify-center",
};

export const Button = forwardRef(function Button(
  { variant = "primary", size = "md", loading = false, icon: Icon, className, children, disabled, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex shrink-0 items-center font-semibold whitespace-nowrap transition-[background-color,border-color,color,filter,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : Icon ? <Icon className="h-4 w-4" aria-hidden /> : null}
      {children}
    </button>
  );
});

// ------------------------------------------------------------------ Card

export function Card({ as = "section", className, children, ...props }) {
  return React.createElement(
    as,
    { className: cn("rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]", className), ...props },
    children,
  );
}

export function CardHeader({ title, subtitle, icon: Icon, action, className, id }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 px-5 pt-5", className)}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-ink-2">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h2 id={id} className="text-[15px] font-semibold text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[13px] text-ink-3">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ Badge

const BADGE_TONES = {
  neutral: "bg-surface-2 text-ink-2",
  positive: "bg-positive-soft text-positive",
  negative: "bg-negative-soft text-negative",
  warning: "bg-warning-soft text-warning",
  info: "bg-info-soft text-info",
  brand: "bg-brand-soft text-brand-ink",
};
export function Badge({ tone = "neutral", icon: Icon, className, children }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap", BADGE_TONES[tone], className)}>
      {Icon && <Icon className="h-3 w-3" aria-hidden />}
      {children}
    </span>
  );
}

// ------------------------------------------------------------------ Form fields

export function Field({ label, hint, error, children, className, optional }) {
  const id = useId();
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-[13px] font-medium text-ink-2">
          {label}
          {optional && <span className="text-xs font-normal text-ink-3">Optional</span>}
        </label>
      )}
      {React.cloneElement(children, { id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {error ? (
        <p id={`${id}-err`} className="mt-1.5 text-xs font-medium text-negative">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn(inputClass, className)} {...props} />;
});

export const Select = forwardRef(function Select({ className, children, ...props }, ref) {
  return (
    <select ref={ref} className={cn(inputClass, "appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-9", className)} style={{ backgroundImage: CHEVRON }} {...props}>
      {children}
    </select>
  );
});
const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2366748a' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`;

// ------------------------------------------------------------------ Segmented control

/** A radio group styled as a segmented control; arrow keys move between options. */
export function Segmented({ options, value, onChange, label, size = "md", className }) {
  const onKeyDown = (e) => {
    const enabled = options.filter((o) => !o.disabled);
    const i = enabled.findIndex((o) => o.value === value);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const next = enabled[(i + (e.key === "ArrowRight" ? 1 : enabled.length - 1)) % enabled.length];
      onChange(next.value);
      e.currentTarget.querySelector(`[data-value="${next.value}"]`)?.focus();
    }
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={cn("inline-flex rounded-[10px] bg-surface-2 p-0.5", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            data-value={o.value}
            tabIndex={active ? 0 : -1}
            disabled={o.disabled}
            title={o.disabled ? o.disabledReason : undefined}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
              size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-[13px]",
              active ? "bg-surface text-ink shadow-sm" : "text-ink-3 hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ Progress

const PROGRESS_TONES = { brand: "bg-brand", positive: "bg-positive", warning: "bg-warning", negative: "bg-negative", navy: "bg-ink" };
export function Progress({ value, tone = "brand", label, className, size = "md" }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn("w-full overflow-hidden rounded-full bg-surface-3", size === "sm" ? "h-1.5" : "h-2", className)}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-500 ease-out", PROGRESS_TONES[tone])} style={{ width: `${pct}%` }} />
    </div>
  );
}

// ------------------------------------------------------------------ Tooltip

/** CSS-only tooltip shown on hover and keyboard focus. The trigger keeps its own accessible name. */
export function Tooltip({ content, side = "top", children, disabled }) {
  if (disabled || !content) return children;
  const pos = {
    top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
    right: "left-full top-1/2 -translate-y-1/2 ml-3",
    bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
  }[side];
  return (
    <span className="group/tt relative inline-flex">
      {children}
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute z-50 whitespace-nowrap rounded-md bg-[#0b1426] px-2 py-1 text-xs font-medium text-white opacity-0 shadow-[var(--shadow-pop)] transition-opacity duration-150 group-hover/tt:opacity-100 group-focus-within/tt:opacity-100",
          pos,
        )}
      >
        {content}
      </span>
    </span>
  );
}

// ------------------------------------------------------------------ Loading / empty / error

export function Skeleton({ className }) {
  return <div aria-hidden className={cn("animate-[shimmer_1.4s_ease-in-out_infinite] rounded-lg bg-surface-3", className)} />;
}

export function Spinner({ className, label = "Loading" }) {
  return <Loader2 role="status" aria-label={label} className={cn("h-5 w-5 animate-spin text-ink-3", className)} />;
}

export function EmptyState({ icon: Icon, title, description, action, className, compact }) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", compact ? "px-4 py-8" : "px-6 py-14", className)}>
      {Icon && (
        <span className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-surface-2 text-ink-3">
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      )}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] text-ink-3">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message = "Something went wrong.", onRetry, className }) {
  return (
    <div role="alert" className={cn("flex flex-wrap items-center justify-between gap-3 rounded-xl border border-negative/25 bg-negative-soft px-4 py-3 text-sm text-negative", className)}>
      <span>{message}</span>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Page header

export function PageHeader({ title, description, actions, eyebrow }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-[13px] font-medium text-ink-3">{eyebrow}</p>}
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-ink-3">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
