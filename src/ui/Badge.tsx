import { type HTMLAttributes, forwardRef } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import clsx from "clsx";

// Bootstrap's `badge rounded-pill`, Tailwind `rounded-full` chips, and MUI's
// `Chip` were all doing the same job — a small status/count/category label.
// rounded-full (radius.full), never radius.md — a badge is a pill, not a
// small card.
const badge = cva("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-body text-xs font-semibold", {
  variants: {
    variant: {
      neutral: "bg-background text-text-secondary",
      primary: "bg-primary-light text-accent-text",
      success: "bg-success/10 text-success",
      warning: "bg-warning/10 text-warning",
      danger: "bg-danger/10 text-danger",
      info: "bg-primary-light/70 text-accent-text",
    },
  },
  defaultVariants: { variant: "neutral" },
});

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badge> {}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(function Badge({ className, variant, ...props }, ref) {
  return <span ref={ref} className={clsx(badge({ variant }), className)} {...props} />;
});
