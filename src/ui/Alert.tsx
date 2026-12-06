import { type HTMLAttributes, type ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import clsx from "clsx";

const alertStyles = cva("flex items-start gap-3 rounded-md border px-4 py-3.5 font-body text-sm", {
  variants: {
    variant: {
      info: "border-info/25 bg-primary-light/50 text-text-primary",
      success: "border-success/25 bg-success/10 text-text-primary",
      warning: "border-warning/30 bg-warning/10 text-text-primary",
      danger: "border-danger/25 bg-danger/10 text-text-primary",
    },
  },
  defaultVariants: { variant: "info" },
});

const ICON_TONE = {
  info: "text-accent-text",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
} as const;

export interface AlertProps extends Omit<HTMLAttributes<HTMLDivElement>, "title">, VariantProps<typeof alertStyles> {
  title?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
}

export function Alert({
  variant = "info",
  title,
  action,
  onDismiss,
  children,
  className,
  ...props
}: AlertProps) {
  const tone = variant ?? "info";
  return (
    <div role="status" className={clsx(alertStyles({ variant }), className)} {...props}>
      <span className={clsx("mt-0.5 shrink-0", ICON_TONE[tone])} aria-hidden="true">
        {tone === "success" ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
            <circle cx="12" cy="12" r="9" />
            <path d="M8.5 12.5l2.3 2.3 4.7-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : tone === "warning" || tone === "danger" ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4.5M12 16h.01" strokeLinecap="round" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 8h.01" strokeLinecap="round" />
          </svg>
        )}
      </span>
      <div className="min-w-0 flex-1">
        {title && <div className="font-semibold text-text-primary">{title}</div>}
        {children && <div className={clsx("text-text-secondary", title && "mt-0.5")}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
      {onDismiss && (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onDismiss}
          className="shrink-0 rounded p-1 text-text-tertiary hover:text-text-primary"
        >
          ✕
        </button>
      )}
    </div>
  );
}
