import React, { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { Button } from "./primitives";
import { cn } from "./tokens";

/**
 * Modal dialog on the native <dialog> element: the browser provides the focus trap,
 * Escape-to-close, inert background and returns focus to the trigger on close.
 * Renders as a bottom sheet on phones. variant="drawer" slides in from the right.
 */
export function Dialog({ open, onClose, title, description, children, footer, size = "md", variant = "dialog", labelledBy }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      // showModal() focuses the first focusable element; prefer a field marked data-autofocus
      el.querySelector("[data-autofocus]")?.focus();
    }
    if (!open && el.open) el.close();
  }, [open]);

  // Lock page scroll while open
  useEffect(() => {
    if (!open) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, [open]);

  const width = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl" }[size];
  const isDrawer = variant === "drawer";

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy ?? titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose?.(); // click on the backdrop
      }}
      className={cn(
        "pp-dialog bg-surface text-ink shadow-[var(--shadow-dialog)] backdrop:bg-transparent p-0 max-w-none max-h-none overflow-hidden",
        isDrawer
          ? "pp-drawer m-0 ml-auto h-dvh w-full sm:max-w-md border-l border-line"
          : cn("mx-auto mb-0 mt-auto w-full rounded-t-2xl sm:my-auto sm:rounded-2xl max-h-[92dvh]", width),
      )}
    >
      {open && (
        <div className={cn("flex flex-col", isDrawer ? "h-full" : "max-h-[92dvh]")}>
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-semibold text-ink">{title}</h2>
              {description && <p className="mt-0.5 text-[13px] text-ink-3">{description}</p>}
            </div>
            <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close">
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 custom-scrollbar">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface px-5 py-3.5">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/** Confirmation for destructive actions. `onConfirm` may return a promise; the button shows progress. */
export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel = "Delete", tone = "danger" }) {
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      size="sm"
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} onClick={confirm} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-negative-soft text-negative">
          <AlertTriangle className="h-4 w-4" aria-hidden />
        </span>
        <p className="text-sm text-ink-2">{description}</p>
      </div>
    </Dialog>
  );
}
