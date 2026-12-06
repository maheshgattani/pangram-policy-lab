import clsx from "clsx";

export interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  showValue?: boolean;
  className?: string;
}

/**
 * Linear completion bar with optional tabular-nums percentage readout.
 */
export function ProgressBar({ value, max = 100, label, showValue = false, className }: ProgressBarProps) {
  const pct = Math.max(0, Math.min(100, Math.round((value / max) * 100)));
  return (
    <div className={clsx("flex flex-col gap-1.5 font-body", className)}>
      {(label || showValue) && (
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-text-secondary">{label}</span>
          {showValue && <span className="tabular-nums text-accent-text">{pct}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 w-full overflow-hidden rounded-full bg-border"
      >
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export interface StepperProps {
  steps: string[];
  currentStep: number;
  className?: string;
}

/**
 * Multi-step onboarding or wizard progress indicator.
 */
export function Stepper({ steps, currentStep, className }: StepperProps) {
  return (
    <ol className={clsx("flex items-center gap-2 font-body", className)}>
      {steps.map((label, idx) => {
        const done = idx < currentStep;
        const active = idx === currentStep;
        return (
          <li key={label} className="flex flex-1 items-center gap-2">
            <span
              className={clsx(
                "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums",
                done || active
                  ? "bg-primary text-white"
                  : "border border-border bg-surface text-text-tertiary"
              )}
            >
              {done ? "✓" : idx + 1}
            </span>
            <span
              className={clsx(
                "truncate text-xs font-semibold",
                active ? "text-text-primary" : done ? "text-accent-text" : "text-text-tertiary"
              )}
            >
              {label}
            </span>
            {idx < steps.length - 1 && (
              <span className={clsx("h-px flex-1", done ? "bg-primary" : "bg-border")} aria-hidden="true" />
            )}
          </li>
        );
      })}
    </ol>
  );
}
