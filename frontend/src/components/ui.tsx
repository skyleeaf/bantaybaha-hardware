import { useEffect, useRef, type ReactNode } from "react";

import type { PassabilityStatus } from "../lib/api";
import { statusLabel, statusTone } from "../lib/format";

export function StatusChip({
  status,
  className = "",
}: {
  status: PassabilityStatus | null;
  className?: string;
}) {
  const tone = statusTone(status);
  return (
    <span className={`status-chip tone-${tone} ${className}`}>{statusLabel(status)}</span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => {
      const focusable = panelRef.current?.querySelector<HTMLElement>(
        "button, input, select, textarea, a[href]",
      );
      focusable?.focus();
    }, 30);

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[900] flex items-end justify-center bg-[#12201c]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92vh] w-full overflow-y-auto border border-line bg-surface p-6 shadow-[0_24px_80px_rgba(18,32,28,0.28)] sm:max-w-[520px] sm:rounded-[3px] sm:p-8"
      >
        <div className="flex items-start justify-between gap-6">
          <div>
            <h2 className="display text-[34px] leading-[1.02]">{title}</h2>
            {description ? (
              <p className="mt-2 max-w-[40ch] text-[13px] leading-relaxed text-muted">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-quiet -mr-2 -mt-2 h-11 w-11 shrink-0 p-0 text-[20px]"
            aria-label="Close dialog"
          >
            ×
          </button>
        </div>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-[160px] flex-col items-start justify-center border border-dashed border-line-strong bg-paper/50 p-6">
      <p className="text-[14px] font-semibold text-ink">{title}</p>
      {children ? <div className="mt-2 max-w-[52ch] text-[13px] leading-relaxed text-muted">{children}</div> : null}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 border border-[#a83c30]/35 bg-[#a83c30]/5 px-4 py-3"
    >
      <p className="text-[13px] text-[#8f3026]">{message}</p>
      {onRetry ? (
        <button type="button" className="btn btn-outline min-h-[36px] px-3 text-[12px]" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}
