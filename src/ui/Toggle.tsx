import { type InputHTMLAttributes, type ReactNode, forwardRef, useId } from "react";
import clsx from "clsx";

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
}

export function Switch({ checked, onChange, label, description, disabled, className }: SwitchProps) {
  const id = useId();
  return (
    <div className={clsx("flex items-start justify-between gap-3", className)}>
      {(label || description) && (
        <label htmlFor={id} className={clsx("cursor-pointer select-none", disabled && "cursor-not-allowed opacity-50")}>
          {label && <span className="block font-body text-sm font-semibold text-text-primary">{label}</span>}
          {description && <span className="mt-0.5 block font-body text-xs text-text-secondary">{description}</span>}
        </label>
      )}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={clsx(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-50",
          checked ? "bg-primary" : "bg-border"
        )}
      >
        <span
          className={clsx(
            "inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform",
            checked ? "translate-x-5" : "translate-x-0.5"
          )}
        />
      </button>
    </div>
  );
}

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: ReactNode;
  description?: ReactNode;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, className, id, disabled, ...props },
  ref
) {
  const autoId = useId();
  const resolvedId = id ?? autoId;
  return (
    <label
      htmlFor={resolvedId}
      className={clsx(
        "flex cursor-pointer items-start gap-2.5 select-none",
        disabled && "cursor-not-allowed opacity-50",
        className
      )}
    >
      <input
        ref={ref}
        id={resolvedId}
        type="checkbox"
        disabled={disabled}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-border text-primary accent-primary focus:ring-2 focus:ring-primary/25"
        {...props}
      />
      <span className="flex flex-col">
        <span className="font-body text-sm font-medium text-text-primary">{label}</span>
        {description && <span className="mt-0.5 font-body text-xs text-text-secondary">{description}</span>}
      </span>
    </label>
  );
});
