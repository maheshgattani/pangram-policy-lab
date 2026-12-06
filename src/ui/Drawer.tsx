import { type ReactNode, useEffect, useId } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  side?: "right" | "left";
  className?: string;
}

/**
 * Slide-over detail/filter sheet with Escape + backdrop dismissal.
 */
export function Drawer({ open, onClose, title, children, footer, side = "right", className }: DrawerProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className={clsx("fixed inset-0 z-[200] flex bg-slate-950/50 backdrop-blur-sm", side === "right" ? "justify-end" : "justify-start")}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={clsx(
          "flex h-full w-full max-w-md flex-col border-border bg-surface font-body shadow-lg",
          side === "right" ? "border-l" : "border-r",
          className
        )}
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div id={titleId} className="font-display text-lg font-bold text-text-primary">{title}</div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-md p-1.5 text-text-tertiary hover:bg-background hover:text-text-primary"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
        {footer && <div className="border-t border-border px-6 py-4">{footer}</div>}
      </aside>
    </div>,
    document.body
  );
}
