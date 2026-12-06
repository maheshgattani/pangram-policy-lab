import {
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  forwardRef,
  useId,
} from "react";
import clsx from "clsx";

const baseFieldClass =
  "w-full rounded-sm border bg-surface px-3.5 font-body text-sm text-text-primary transition-colors placeholder:text-text-tertiary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid, ...props },
  ref
) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={clsx(
        baseFieldClass,
        "h-10 py-2",
        invalid ? "border-danger focus:border-danger focus:ring-danger/20" : "border-border",
        className
      )}
      {...props}
    />
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, invalid, rows = 3, ...props },
  ref
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={clsx(
        baseFieldClass,
        "py-2.5 leading-normal",
        invalid ? "border-danger focus:border-danger focus:ring-danger/20" : "border-border",
        className
      )}
      {...props}
    />
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, invalid, children, ...props },
  ref
) {
  return (
    <select
      ref={ref}
      aria-invalid={invalid || undefined}
      className={clsx(
        baseFieldClass,
        "h-10 py-2 pr-8",
        invalid ? "border-danger focus:border-danger focus:ring-danger/20" : "border-border",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
});

export interface FieldProps {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
}

export function Field({ label, htmlFor, hint, error, required, children, className }: FieldProps) {
  const fallbackId = useId();
  const id = htmlFor ?? fallbackId;
  return (
    <div className={clsx("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="font-body text-sm font-semibold text-text-primary">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </label>
      {children}
      {error ? (
        <p className="font-body text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="font-body text-xs text-text-tertiary">{hint}</p>
      ) : null}
    </div>
  );
}
