import { useEffect, useState } from "react";
import { BookOpen, HelpCircle, Search, X } from "lucide-react";
import { Badge, Drawer } from "../ui";
import { GLOSSARY_ENTRIES, type GlossaryTermId } from "../lib/glossary";

interface HelpGlossaryDrawerProps {
  open: boolean;
  focusedTerm: GlossaryTermId | null;
  onClose: () => void;
}

const GUIDE_STEPS = [
  {
    step: "1",
    title: "Load a batch of scored documents",
    body: "Use our built-in 450-document sample batch right away, or upload your own Pangram Bulk API results JSON file. Everything stays inside your browser.",
  },
  {
    step: "2",
    title: "Choose your real-world safety limits",
    body: "Pick your use case (Hiring, Publishing, or Education), how strict you want to be about avoiding mistakes on real humans, and how many documents your team has time to review.",
  },
  {
    step: "3",
    title: "Get your ready-to-use policy",
    body: "Review the plain-English rules, check how many AI docs get caught vs. how many real humans stay safe, inspect any highlighted document, and copy the policy.json file for your team.",
  },
];

export function HelpGlossaryDrawer({ open, focusedTerm, onClose }: HelpGlossaryDrawerProps) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open || !focusedTerm) return;
    setQuery("");
    // Scroll focused term into view cleanly after render
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`glossary-${focusedTerm}`);
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, focusedTerm]);

  const q = query.trim().toLowerCase();
  const filtered = GLOSSARY_ENTRIES.filter((entry) => {
    if (!q) return true;
    return `${entry.term} ${entry.aka ?? ""} ${entry.short} ${entry.plainEnglish}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-accent-text" aria-hidden="true" />
          Help Guide &amp; Plain-English Glossary
        </span>
      }
      className="max-w-lg"
    >
      <div className="space-y-6">
        {/* Quick 3-Step Walkthrough */}
        <section className="space-y-3">
          <h3 className="font-display text-sm font-bold text-text-primary">
            How to Use This Tool (3 Simple Steps)
          </h3>
          <div className="space-y-2.5">
            {GUIDE_STEPS.map((g) => (
              <div
                key={g.step}
                className="flex items-start gap-3 rounded-md border border-border bg-background p-3 text-xs"
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-xs font-bold text-white">
                  {g.step}
                </span>
                <div className="space-y-0.5">
                  <div className="font-semibold text-text-primary">{g.title}</div>
                  <p className="leading-relaxed text-text-secondary">{g.body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Searchable Plain-English Glossary */}
        <section className="space-y-3 border-t border-border pt-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-text-primary">
              <HelpCircle className="h-4 w-4 text-accent-text" aria-hidden="true" />
              Plain-English Glossary ({GLOSSARY_ENTRIES.length} terms)
            </h3>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any term (e.g., FPR, Humanizer)…"
              aria-label="Search glossary terms"
              className="field-focus min-h-[44px] w-full rounded-md border border-border bg-background py-2 pl-9 pr-9 text-sm text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear glossary search"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-text-tertiary hover:text-text-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {filtered.map((entry) => {
              const isFocused = focusedTerm === entry.id;
              return (
                <div
                  key={entry.id}
                  id={`glossary-${entry.id}`}
                  className={
                    isFocused
                      ? "tint-primary space-y-1.5 rounded-md border p-3.5 text-xs"
                      : "space-y-1.5 rounded-md border border-border bg-surface p-3.5 text-xs"
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-display text-sm font-bold text-text-primary">
                      {entry.term}
                    </span>
                    {entry.aka && <Badge variant={isFocused ? "primary" : "neutral"}>{entry.aka}</Badge>}
                  </div>
                  <p className="font-medium text-text-primary">{entry.short}</p>
                  <p className="leading-relaxed text-text-secondary">{entry.plainEnglish}</p>
                  <p className="rounded bg-background px-2.5 py-1.5 text-[11px] text-text-secondary">
                    <strong className="text-text-primary">Example:</strong> {entry.example}
                  </p>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <p className="py-4 text-center text-xs text-text-secondary">
                No matching glossary terms.
              </p>
            )}
          </div>
        </section>
      </div>
    </Drawer>
  );
}
