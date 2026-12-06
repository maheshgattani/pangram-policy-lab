import { type ReactNode } from "react";
import { HelpCircle } from "lucide-react";
import type { GlossaryTermId } from "../lib/glossary";

interface TermLinkProps {
  term: GlossaryTermId;
  onOpenTerm: (term: GlossaryTermId) => void;
  children?: ReactNode;
  iconOnly?: boolean;
  label?: string;
}

/**
 * Inline plain-English definition trigger. Clicking opens the Help & Glossary
 * drawer directly focused on the referenced term.
 */
export function TermLink({ term, onOpenTerm, children, iconOnly = false, label }: TermLinkProps) {
  if (iconOnly) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenTerm(term);
        }}
        aria-label={label ?? `Explain ${term}`}
        title={label ?? "Click for plain-English definition"}
        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-text-tertiary transition-colors hover:bg-primary-light hover:text-accent-text"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpenTerm(term);
      }}
      className="inline-flex items-center gap-1 border-b border-dotted border-primary text-left font-semibold text-accent-text transition-colors hover:border-solid"
    >
      <span>{children}</span>
      <HelpCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
    </button>
  );
}
