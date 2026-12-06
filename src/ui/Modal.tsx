import { type ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";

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

// Portal + dim/blur overlay + centered rounded card + close button — the
// same shape every app built independently (a hand-rolled CSS overlay, a
// Tailwind `fixed inset-0` div, and a UI-library Dialog all converge on
// this). Esc-to-close and overlay-click-to-close are both wired here so no
// consuming app has to re-derive them.
export function Modal({ open, onClose, title, children, footer, size = "md", className }: ModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-text-primary/60 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (!cardRef.current?.contains(e.target as Node)) onClose();
      }}
    >
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        className={clsx("w-full overflow-hidden rounded-md bg-surface shadow-lg", SIZES[size], className)}
      >
        {title && (
          <div className="flex items-center justify-between border-b border-border px-6 py-4">
            <div className="font-display text-lg font-bold text-text-primary">{title}</div>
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
