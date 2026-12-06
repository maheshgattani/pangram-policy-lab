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

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** @default "md" */
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZES = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-2xl" } as const;

export function Modal({ open, onClose, title, children, footer, size = "md", className }: ModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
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
      const card = cardRef.current;
      if (!card || card.contains(document.activeElement)) return;
      const focusables = getFocusableElements(card);
      (focusables[0] ?? card).focus();
    }, 0);

    function onKeyDown(e: KeyboardEvent) {
      if (!isTopOverlay(overlayId)) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === "Tab") {
        trapFocusInContainer(cardRef.current, e);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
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
      className="fixed inset-0 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (isTopOverlay(overlayId) && !cardRef.current?.contains(e.target as Node)) {
          onCloseRef.current();
        }
      }}
    >
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={clsx(
          "w-full overflow-hidden rounded-md border border-border bg-surface shadow-lg focus:outline-none",
          SIZES[size],
          className
        )}
      >
        {title && (
          <div className="flex items-center justify-between border-b border-border px-6 py-4">
            <div id={titleId} className="font-display text-lg font-bold text-text-primary">{title}</div>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="rounded-md p-1.5 text-text-tertiary hover:bg-background hover:text-text-primary"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        )}
        <div className="p-6">{children}</div>
        {footer && <div className="border-t border-border px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
