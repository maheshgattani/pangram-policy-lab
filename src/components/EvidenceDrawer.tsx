import { AlertTriangle, CheckCircle2, FileWarning, ShieldAlert } from "lucide-react";
import { Alert, Badge, Drawer, ProgressBar } from "../ui";
import type { GlossaryTermId } from "../lib/glossary";
import { buildHighlightSegments, formatPct } from "../lib/stats";
import type { DocumentEvaluation, PolicyDecision, PredictionWindow } from "../lib/types";
import { TermLink } from "./TermLink";

interface EvidenceDrawerProps {
  evaluation: DocumentEvaluation | null;
  onClose: () => void;
  onOpenHelp: (term?: GlossaryTermId) => void;
}

const DECISION_BADGE: Record<PolicyDecision, "success" | "warning" | "danger" | "neutral"> = {
  ALLOW: "success",
  HUMAN_REVIEW: "warning",
  ESCALATE: "danger",
  UNSCORED: "neutral",
};

const DECISION_PLAIN: Record<PolicyDecision, string> = {
  ALLOW: "Pass Automatically",
  HUMAN_REVIEW: "Send to Human Reviewer",
  ESCALATE: "Priority Escalation",
  UNSCORED: "Skipped (Unscored)",
};

const TRUTH_LABELS: Record<string, string> = {
  human: "Real Human",
  benign_copy_edit: "Grammar-Edited Human",
  pure_ai: "Pure AI",
  humanized: "Disguised AI (Humanizer)",
  unlabeled: "Unlabeled",
};

function windowSpanClass(win: PredictionWindow | null): string {
  if (!win) return "";
  if (win.is_humanized) return "span-humanized";
  if (win.label === "AI-Generated") return "span-ai";
  if (win.label === "AI-Assisted") return "span-assisted";
  return "span-human";
}

export function EvidenceDrawer({ evaluation, onClose, onOpenHelp }: EvidenceDrawerProps) {
  if (!evaluation) {
    return (
      <Drawer open={false} onClose={onClose} title="Document Highlights">
        {null}
      </Drawer>
    );
  }

  const { doc, decision, matched_rule_id, rationale } = evaluation;
  const result = doc.item.result;
  const segments = result ? buildHighlightSegments(result.text, result.windows) : [];

  return (
    <Drawer
      open={true}
      onClose={onClose}
      title={
        <div className="flex flex-col gap-0.5 pr-2">
          <span className="font-mono text-xs font-semibold text-text-tertiary">{doc.id}</span>
          <span className="line-clamp-2 text-base font-bold leading-snug text-text-primary">
            {doc.title}
          </span>
        </div>
      }
      className="max-w-xl"
    >
      <div className="space-y-5">
        {/* Verdict & Plain-English Rule Banner */}
        <div className="rounded-md border border-border bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={DECISION_BADGE[decision]}>{DECISION_PLAIN[decision]}</Badge>
              <Badge variant="neutral">Actual: {TRUTH_LABELS[doc.ground_truth] ?? doc.ground_truth}</Badge>
              {doc.cohort !== "general" && (
                <Badge variant="primary">{doc.cohort.toUpperCase()}</Badge>
              )}
            </div>
            <span className="font-mono text-xs text-text-tertiary">
              {doc.word_count} words
            </span>
          </div>
          <div className="mt-3 flex items-start gap-2 text-xs text-text-secondary">
            {decision === "ESCALATE" ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
            ) : decision === "HUMAN_REVIEW" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            ) : decision === "UNSCORED" ? (
              <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-text-tertiary" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            )}
            <div className="space-y-1">
              <div className="font-semibold text-text-primary">
                Why: <span className="font-mono text-[11px] text-text-secondary">{matched_rule_id}</span>
              </div>
              <p>{rationale}</p>
            </div>
          </div>
        </div>

        {decision === "UNSCORED" || !result ? (
          <Alert variant="warning" title="Document Was Not Scored by Pangram">
            {doc.item.error ||
              "Pangram did not return a score for this document (typically because it has fewer than 50 words). We show it explicitly as Skipped so your accuracy numbers stay honest."}
          </Alert>
        ) : (
          <>
            {/* Pangram 4.1 Score Breakdown */}
            <div className="space-y-3 rounded-md border border-border bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-text-primary">
                  Pangram {result.version ?? "4.1"} Scores
                </h3>
                <span className="font-mono text-xs text-text-tertiary">{result.headline}</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex justify-between font-medium">
                    <span className="text-text-secondary">Pure AI</span>
                    <span className="font-mono font-bold tabular-nums text-text-primary">
                      {formatPct(result.fraction_ai, 1)}
                    </span>
                  </div>
                  <ProgressBar value={result.fraction_ai * 100} />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between font-medium">
                    <span className="text-text-secondary">Grammar / AI-Assisted</span>
                    <span className="font-mono font-bold tabular-nums text-text-primary">
                      {formatPct(result.fraction_ai_assisted, 1)}
                    </span>
                  </div>
                  <ProgressBar value={result.fraction_ai_assisted * 100} />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between font-medium">
                    <span className="text-text-secondary">Human Written</span>
                    <span className="font-mono font-bold tabular-nums text-text-primary">
                      {formatPct(result.fraction_human, 1)}
                    </span>
                  </div>
                  <ProgressBar value={result.fraction_human * 100} />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between font-medium">
                    <span className="inline-flex items-center gap-1 text-text-secondary">
                      Disguised AI
                      <TermLink term="humanizer" onOpenTerm={onOpenHelp} iconOnly label="Explain Disguised AI" />
                    </span>
                    <span className="font-mono font-bold tabular-nums text-text-primary">
                      {formatPct(doc.max_humanizer_score, 1)}
                    </span>
                  </div>
                  <ProgressBar value={doc.max_humanizer_score * 100} />
                </div>
              </div>
            </div>

            {/* Highlighted Passages */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-text-primary">
                  Highlighted Passages
                  <TermLink term="window_span" onOpenTerm={onOpenHelp} iconOnly label="Explain Highlighted Passages" />
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-text-secondary">
                  <span className="span-ai rounded px-1.5 py-0.5">Pure AI</span>
                  <span className="span-assisted rounded px-1.5 py-0.5">AI-Assisted</span>
                  <span className="span-humanized rounded px-1.5 py-0.5">Disguised AI</span>
                </div>
              </div>

              <div className="whitespace-pre-wrap rounded-md border border-border bg-background p-4 text-sm leading-relaxed text-text-primary">
                {segments.map((seg, i) => (
                  <span
                    key={`${seg.start}-${seg.end}-${i}`}
                    className={windowSpanClass(seg.window)}
                    title={
                      seg.window
                        ? `${seg.window.label} · AI score ${(seg.window.ai_assistance_score * 100).toFixed(0)}% · Disguised AI ${((seg.window.humanizer_score ?? 0) * 100).toFixed(0)}%`
                        : undefined
                    }
                  >
                    {seg.text}
                  </span>
                ))}
              </div>
            </div>

            {/* Section-by-Section Breakdown */}
            <div className="space-y-2">
              <h3 className="font-display text-sm font-bold text-text-primary">
                Section Breakdown ({result.windows.length} sections)
              </h3>
              <div className="space-y-2">
                {result.windows.map((win, idx) => (
                  <div
                    key={`${win.start_index}-${win.end_index}-${idx}`}
                    className="rounded-md border border-border bg-surface p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-text-tertiary">Section {idx + 1}</span>
                        <Badge
                          variant={
                            win.label === "AI-Generated"
                              ? "danger"
                              : win.label === "AI-Assisted"
                                ? "warning"
                                : "success"
                          }
                        >
                          {win.label}
                        </Badge>
                        {win.is_humanized && <Badge variant="primary">Disguised AI Flagged</Badge>}
                      </div>
                      <span className="font-mono text-[11px] text-text-tertiary">
                        {win.word_count} words
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums text-text-secondary">
                      <div>AI: {(win.ai_assistance_score * 100).toFixed(0)}%</div>
                      <div>Disguised: {((win.humanizer_score ?? 0) * 100).toFixed(0)}%</div>
                      <div>
                        Confidence:{" "}
                        {win.calibrated_confidence !== undefined
                          ? `${(win.calibrated_confidence * 100).toFixed(1)}%`
                          : win.confidence}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </Drawer>
  );
}
