import { type ReactNode } from "react";
import clsx from "clsx";

export interface TabOption<T extends string = string> {
  value: T;
  label: ReactNode;
  badge?: ReactNode;
}

export interface SegmentedControlProps<T extends string = string> {
  options: Array<TabOption<T>>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      className={clsx(
        "inline-flex items-center gap-1 rounded-button border border-border bg-background p-1",
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={clsx(
              "inline-flex items-center gap-1.5 rounded-button px-3.5 py-1.5 font-body text-sm transition-all",
              active
                ? "bg-surface font-semibold text-text-primary shadow-sm"
                : "font-medium text-text-secondary hover:text-text-primary"
            )}
          >
            {opt.label}
            {opt.badge}
          </button>
        );
      })}
    </div>
  );
}

export interface TabsProps<T extends string = string> {
  options: Array<TabOption<T>>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

export function Tabs<T extends string = string>({ options, value, onChange, className }: TabsProps<T>) {
  return (
    <div role="tablist" className={clsx("flex items-center gap-6 border-b border-border", className)}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={clsx(
              "-mb-px inline-flex items-center gap-2 border-b-2 pb-3 pt-1 font-body text-sm transition-colors",
              active
                ? "border-primary font-semibold text-accent-text"
                : "border-transparent font-medium text-text-secondary hover:text-text-primary"
            )}
          >
            {opt.label}
            {opt.badge}
          </button>
        );
      })}
    </div>
  );
}
