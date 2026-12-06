import { type HTMLAttributes, forwardRef } from "react";
import clsx from "clsx";

// rounded-md, not rounded-lg/xl — radius.md is the card/container radius in
// every brand's tokens. radius.lg/xl are reserved for large hero imagery and
// pill-shaped tags, never a card (see tokens/SCHEMA.md's Radius section —
// this exact substitution, in the token scale's own reference component, is
// what a real app copied and shipped across six screens before anyone caught it).
export const Card = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function Card(
  { className, ...props },
  ref
) {
  return (
    <div
      ref={ref}
      className={clsx("bg-surface border border-border rounded-md shadow-sm p-6", className)}
      {...props}
    />
  );
});
