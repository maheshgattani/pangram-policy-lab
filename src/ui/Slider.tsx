import { type InputHTMLAttributes } from "react";
import clsx from "clsx";

export interface SliderProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> {
  label?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  formatValue?: (value: number) => string;
  minLabel?: string;
  maxLabel?: string;
}

/**
 * Interactive range slider with tabular-nums readout for calculators and planners.
 */
export function Slider({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  formatValue = (v) => String(v),
  minLabel,
  maxLabel,
  className,
  id,
  ...props
}: SliderProps) {
  return (
    <div className={clsx("flex flex-col gap-2 font-body", className)}>
      <div className="flex items-baseline justify-between gap-2">
        {label ? (
          <label htmlFor={id} className="text-sm font-semibold text-text-primary">
            {label}
          </label>
        ) : (
          <span />
        )}
        <span className="text-sm font-bold tabular-nums text-accent-text">{formatValue(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range-slider h-2 w-full cursor-pointer appearance-none rounded-full bg-border accent-primary focus:outline-none field-focus"
        {...props}
      />
      {(minLabel || maxLabel) && (
        <div className="flex justify-between text-xs tabular-nums text-text-tertiary">
          <span>{minLabel ?? min}</span>
          <span>{maxLabel ?? max}</span>
        </div>
      )}
    </div>
  );
}
