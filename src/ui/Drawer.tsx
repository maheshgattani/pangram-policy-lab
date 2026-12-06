import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import {
  getFocusableElements,
  isTopOverlay,
  registerOverlay,
  trapFocusInContainer,
  unregisterOverlay,
} from "./overlayStack";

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
 * Slide-over detail/filter sheet with stacked z-index, Escape dismissal,
 * ref-counted scroll lock, and keyboard focus trapping/restoration.
 */
export function Drawer({ open, onClose, title, children, footer, side = "right", className }: DrawerProps) {
  const panelRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const titleId = useId();
  const overlayId = useId();
  const [zIndex, setZIndex] = useState(2010);

  useEffect(() => {
    if (!open) return;
    const prevActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setZIndex(registerOverlay(overlayId));

    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel || panel.contains(document.activeElement)) return;
      const focusables = getFocusableElements(panel);
      (focusables[0] ?? panel).focus();
    }, 0);

    const onKey = (e: KeyboardEvent) => {
      if (!isTopOverlay(overlayId)) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === "Tab") {
        trapFocusInContainer(panelRef.current, e);
      }
    };

    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKey);
      unregisterOverlay(overlayId);
      if (prevActive && prevActive.isConnected) {
        prevActive.focus();
      }
    };
  }, [open, overlayId]);

  if (!open) return null;

  return createPortal(
    <div
      style={{ zIndex }}
      className={clsx("fixed inset-0 flex bg-slate-950/50 backdrop-blur-sm", side === "right" ? "justify-end" : "justify-start")}
      onMouseDown={(e) => {
        if (isTopOverlay(overlayId) && e.target === e.currentTarget) {
          onCloseRef.current();
        }
      }}
    >
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={clsx(
          "flex h-full w-full max-w-md flex-col border-border bg-surface font-body shadow-lg focus:outline-none",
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
