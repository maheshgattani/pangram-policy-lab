import { type HTMLAttributes, forwardRef } from "react";
import clsx from "clsx";

const WIDTHS = {
  popup: "max-w-[380px] px-4",
  sm: "max-w-2xl px-6",
  md: "max-w-4xl px-6",
  lg: "max-w-6xl px-6",
  full: "max-w-none px-6",
} as const;

export interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
  /** Max-width preset for page sections and headers. @default "lg" */
  width?: keyof typeof WIDTHS;
}

export const Container = forwardRef<HTMLDivElement, ContainerProps>(function Container(
  { className, width = "lg", ...props },
  ref
) {
  return <div ref={ref} className={clsx("mx-auto w-full", WIDTHS[width], className)} {...props} />;
});
