import { type HTMLAttributes, type ReactNode } from "react";
import clsx from "clsx";
import { Badge } from "./Badge";

export interface StatCardProps extends HTMLAttributes<HTMLDivElement> {
  label: ReactNode;
  value: ReactNode;
  delta?: ReactNode;
  deltaTone?: "neutral" | "primary" | "success" | "warning" | "danger";
  hint?: ReactNode;
  icon?: ReactNode;
}

export function StatCard({
  label,
  value,
  delta,
  deltaTone = "success",
  hint,
  icon,
  className,
  ...props
}: StatCardProps) {
  return (
    <div
      className={clsx(
        "flex flex-col justify-between gap-3 rounded-md border border-border bg-surface p-5 shadow-sm",
        className
      )}
      {...props}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-body text-xs font-semibold uppercase tracking-wide text-text-tertiary">{label}</span>
        {icon && <span className="text-text-tertiary">{icon}</span>}
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-display text-3xl font-bold tabular-nums tracking-tight text-text-primary">{value}</span>
        {delta && <Badge variant={deltaTone}>{delta}</Badge>}
      </div>
      {hint && <p className="font-body text-xs text-text-secondary">{hint}</p>}
    </div>
  );
}
