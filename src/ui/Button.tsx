import { type ButtonHTMLAttributes, forwardRef } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import clsx from "clsx";

// Token-backed button primitive (uses CSS custom properties from src/styles/tokens.css).
const button = cva("inline-flex items-center justify-center rounded-button font-body font-semibold transition-colors active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none", {
  variants: {
    variant: {
      primary: "bg-primary text-white hover:bg-primary-dark",
      secondary: "bg-surface text-text-primary border border-border hover:bg-primary-light",
      ghost: "bg-transparent text-accent-text hover:bg-primary-light",
    },
    size: {
      sm: "text-sm px-3 py-1.5",
      md: "text-base px-4 py-2.5",
      lg: "text-lg px-5 py-3",
    },
  },
  defaultVariants: { variant: "primary", size: "md" },
});

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof button> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, ...props },
  ref
) {
  return <button ref={ref} className={clsx(button({ variant, size }), className)} {...props} />;
});
