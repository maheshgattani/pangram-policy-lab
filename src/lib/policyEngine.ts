import { computeCostBreakdown, wilsonInterval95 } from "./stats";
import type {
  ConfusionRow,
  CorpusDocument,
  CorpusMetrics,
  DocumentEvaluation,
  GroundTruthLabel,
  OptimizationConstraints,
  ParetoCandidate,
  PolicyConfig,
  PolicyDecision,
} from "./types";

export const PRESET_POLICIES: Record<string, PolicyConfig> = {
  recruiting: {
    schema_version: "pangram.policy.v1",
    policy_id: "recruiting-ll144-eeoc-v1",
    name: "Recruiting (LL144 / EEOC-Safe)",
    auto_reject_prohibited: true,
    guardrails: {
      min_word_count: 120,
      min_ai_windows_for_escalate: 2,
    },
    thresholds: {
      review_fraction_ai: 0.4,
      escalate_fraction_ai: 0.78,
      review_fraction_ai_assisted: 0.85,
      protect_copy_editing: true,
      review_humanizer_score: 0.55,
      escalate_humanizer_score: 0.8,
      escalate_on_humanizer: false,
    },
    actions: {
      ALLOW: "Advance to Standard Recruiting Stage",
      HUMAN_REVIEW: "Recruiter Evidence Check + Live Follow-Up",
      ESCALATE: "Senior Recruiter Review (No Auto-Reject)",
    },
  },
  publishing: {
    schema_version: "pangram.policy.v1",
    policy_id: "publishing-nature-cope-v1",
    name: "Publishing (Nature / Elsevier / COPE)",
    auto_reject_prohibited: true,
    guardrails: {
      min_word_count: 150,
      min_ai_windows_for_escalate: 2,
    },
    thresholds: {
      review_fraction_ai: 0.25,
      escalate_fraction_ai: 0.55,
      review_fraction_ai_assisted: 0.7,
      protect_copy_editing: true,
      review_humanizer_score: 0.5,
      escalate_humanizer_score: 0.72,
      escalate_on_humanizer: true,
    },
    actions: {
      ALLOW: "Pass to Editorial Peer Review",
      HUMAN_REVIEW: "Editor Disclosure & Span Verification",
      ESCALATE: "Editorial Integrity Hold + Provenance Query",
    },
  },
  education: {
    schema_version: "pangram.policy.v1",
    policy_id: "higher-ed-due-process-v1",
    name: "Higher Ed (Due-Process Safe)",
    auto_reject_prohibited: true,
    guardrails: {
      min_word_count: 200,
      min_ai_windows_for_escalate: 2,
    },
    thresholds: {
      review_fraction_ai: 0.35,
      escalate_fraction_ai: 0.7,
      review_fraction_ai_assisted: 0.75,
      protect_copy_editing: true,
      review_humanizer_score: 0.55,
      escalate_humanizer_score: 0.78,
      escalate_on_humanizer: true,
    },
    actions: {
      ALLOW: "Grade Normally",
      HUMAN_REVIEW: "Instructor Span Check + Draft History Review",
      ESCALATE: "Faculty Conference + Version-History Audit",
    },
  },
};

export function evaluateDocument(doc: CorpusDocument, policy: PolicyConfig): DocumentEvaluation {
  const res = doc.item.result;
  if (!res || doc.item.stage !== "STAGE_SUCCESS" || (res.stage && res.stage !== "STAGE_SUCCESS")) {
    return {
      doc,
      decision: "UNSCORED",
      matched_rule_id: "bulk_item_failed",
      rationale: doc.item.error || "Bulk item did not complete with STAGE_SUCCESS.",
      flagged: false,
    };
  }

  if (doc.word_count < policy.guardrails.min_word_count) {
    return {
      doc,
      decision: "ALLOW",
      matched_rule_id: "guardrail_min_words",
      rationale: `Below ${policy.guardrails.min_word_count}-word floor (${doc.word_count} words); passed to avoid short-text false positives.`,
      flagged: false,
    };
  }

  const t = policy.thresholds;

  // Escalate tier (evaluated before Human Review)
  if (
    t.escalate_on_humanizer &&
    doc.any_humanized &&
    doc.max_humanizer_score >= t.escalate_humanizer_score
  ) {
    return {
      doc,
      decision: "ESCALATE",
      matched_rule_id: "escalate_humanizer_evasion",
      rationale: `Window humanizer score ${(doc.max_humanizer_score * 100).toFixed(0)}% >= ${(t.escalate_humanizer_score * 100).toFixed(0)}% threshold.`,
      flagged: true,
    };
  }

  if (
    res.fraction_ai >= t.escalate_fraction_ai &&
    doc.ai_window_count >= policy.guardrails.min_ai_windows_for_escalate
  ) {
    return {
      doc,
      decision: "ESCALATE",
      matched_rule_id: "escalate_high_pure_ai",
      rationale: `Pure AI fraction ${(res.fraction_ai * 100).toFixed(0)}% >= ${(t.escalate_fraction_ai * 100).toFixed(0)}% across ${doc.ai_window_count} AI windows.`,
      flagged: true,
    };
  }

  // Human Review tier
  if (doc.max_humanizer_score >= t.review_humanizer_score && (doc.any_humanized || doc.max_humanizer_score >= 0.65)) {
    return {
      doc,
      decision: "HUMAN_REVIEW",
      matched_rule_id: "review_suspected_humanizer",
      rationale: `Suspected humanizer window (${(doc.max_humanizer_score * 100).toFixed(0)}% >= ${(t.review_humanizer_score * 100).toFixed(0)}%).`,
      flagged: true,
    };
  }

  if (res.fraction_ai >= t.review_fraction_ai) {
    return {
      doc,
      decision: "HUMAN_REVIEW",
      matched_rule_id: "review_moderate_ai",
      rationale: `Pure AI fraction ${(res.fraction_ai * 100).toFixed(0)}% >= ${(t.review_fraction_ai * 100).toFixed(0)}% review cutoff.`,
      flagged: true,
    };
  }

  const copyEditExempt = t.protect_copy_editing && doc.ai_disclosed;
  if (!copyEditExempt && res.fraction_ai_assisted >= t.review_fraction_ai_assisted) {
    return {
      doc,
      decision: "HUMAN_REVIEW",
      matched_rule_id: "review_heavy_ai_assisted",
      rationale: `AI-assisted fraction ${(res.fraction_ai_assisted * 100).toFixed(0)}% >= ${(t.review_fraction_ai_assisted * 100).toFixed(0)}% tolerance.`,
      flagged: true,
    };
  }

  return {
    doc,
    decision: "ALLOW",
    matched_rule_id: "allow_below_thresholds",
    rationale: "All Pangram 4.1 document & window signals fall within allowed policy limits.",
    flagged: false,
  };
}

const TRUTH_LABELS: Array<{ label: GroundTruthLabel; displayName: string }> = [
  { label: "human", displayName: "Known Human" },
  { label: "benign_copy_edit", displayName: "Benign Copy-Edit" },
  { label: "pure_ai", displayName: "Pure AI" },
  { label: "humanized", displayName: "Humanized AI" },
  { label: "unlabeled", displayName: "Unlabeled" },
];

export function evaluateCorpus(docs: CorpusDocument[], policy: PolicyConfig): CorpusMetrics {
  const evaluations = docs.map((doc) => evaluateDocument(doc, policy));

  const countsByTruth = new Map<GroundTruthLabel, ConfusionRow>();
  for (const row of TRUTH_LABELS) {
    countsByTruth.set(row.label, {
      label: row.label,
      displayName: row.displayName,
      allow: 0,
      human_review: 0,
      escalate: 0,
      unscored: 0,
      total: 0,
    });
  }

  let scoredDocs = 0;
  let unscoredDocs = 0;
  let guardrailBypassed = 0;
  let allowCount = 0;
  let reviewCount = 0;
  let escalateCount = 0;

  let humanScored = 0;
  let humanFlagged = 0;
  let benignScored = 0;
  let benignFlagged = 0;
  let pureAiScored = 0;
  let pureAiCaught = 0;
  let humanizedScored = 0;
  let humanizedCaught = 0;

  for (const ev of evaluations) {
    const row = countsByTruth.get(ev.doc.ground_truth)!;
    row.total += 1;

    if (ev.decision === "UNSCORED") {
      unscoredDocs += 1;
      row.unscored += 1;
      continue;
    }

    scoredDocs += 1;
    if (ev.matched_rule_id === "guardrail_min_words") {
      guardrailBypassed += 1;
    }

    if (ev.decision === "ALLOW") {
      allowCount += 1;
      row.allow += 1;
    } else if (ev.decision === "HUMAN_REVIEW") {
      reviewCount += 1;
      row.human_review += 1;
    } else {
      escalateCount += 1;
      row.escalate += 1;
    }

    switch (ev.doc.ground_truth) {
      case "human":
        humanScored += 1;
        if (ev.flagged) humanFlagged += 1;
        break;
      case "benign_copy_edit":
        benignScored += 1;
        if (ev.flagged) benignFlagged += 1;
        break;
      case "pure_ai":
        pureAiScored += 1;
        if (ev.flagged) pureAiCaught += 1;
        break;
      case "humanized":
        humanizedScored += 1;
        if (ev.flagged) humanizedCaught += 1;
        break;
      default:
        break;
    }
  }

  const totalAiScored = pureAiScored + humanizedScored;
  const totalAiCaught = pureAiCaught + humanizedCaught;
  const hasGroundTruth = humanScored + benignScored + totalAiScored > 0;
  const queueTotal = reviewCount + escalateCount;

  const confusion = TRUTH_LABELS.map((t) => countsByTruth.get(t.label)!).filter((r) => r.total > 0);

  return {
    total_docs: docs.length,
    scored_docs: scoredDocs,
    unscored_docs: unscoredDocs,
    guardrail_bypassed_docs: guardrailBypassed,
    has_ground_truth: hasGroundTruth,
    known_human_fpr: wilsonInterval95(humanFlagged, humanScored),
    benign_copy_edit_overflag_rate: benignScored > 0 ? benignFlagged / benignScored : null,
    pure_ai_catch_rate: pureAiScored > 0 ? pureAiCaught / pureAiScored : null,
    humanized_catch_rate: humanizedScored > 0 ? humanizedCaught / humanizedScored : null,
    combined_ai_catch_rate: totalAiScored > 0 ? totalAiCaught / totalAiScored : null,
    review_queue_count: queueTotal,
    escalate_count: escalateCount,
    review_queue_rate: scoredDocs > 0 ? queueTotal / scoredDocs : 0,
    allow_count: allowCount,
    confusion,
    cost: computeCostBreakdown(docs, "pangram-4"),
    evaluations,
  };
}

/**
 * Constrained Pareto Frontier Optimizer:
 * Sweeps the multi-dimensional Pangram 4.1 threshold space (fraction_ai, humanizer_score,
 * fraction_ai_assisted), filters by hard business constraints (Max FPR & Max Review Queue),
 * and extracts non-dominated Pareto operating points maximizing AI + Humanizer Catch Rate.
 */
export function optimizeParetoPolicies(
  docs: CorpusDocument[],
  basePolicy: PolicyConfig,
  constraints: OptimizationConstraints
): ParetoCandidate[] {
  // Pareto optimization requires labeled AI examples to measure recall vs. FPR/queue tradeoffs.
  const hasLabeledAi = docs.some(
    (d) =>
      d.item.result &&
      d.item.stage === "STAGE_SUCCESS" &&
      (!d.item.result.stage || d.item.result.stage === "STAGE_SUCCESS") &&
      (d.ground_truth === "pure_ai" || d.ground_truth === "humanized")
  );
  if (!hasLabeledAi) {
    return [];
  }

  const aiReviewGrid = [0.18, 0.25, 0.32, 0.4, 0.5, 0.62, 0.75];
  const humReviewGrid = [0.42, 0.5, 0.58, 0.68, 0.78];
  const assistGrid = constraints.protect_copy_editing ? [0.75, 0.85, 0.95] : [0.45, 0.6, 0.75];

  interface RawEval {
    policy: PolicyConfig;
    fpr: number | null;
    fprUpper: number | null;
    humanTrials: number;
    catchRate: number;
    pureAi: number;
    humanized: number;
    queueRate: number;
    benignOverflag: number;
    meets: boolean;
  }

  const all: RawEval[] = [];

  for (const revAi of aiReviewGrid) {
    const escAi = Math.min(0.92, Number((revAi + 0.25).toFixed(2)));
    for (const revHum of humReviewGrid) {
      const escHum = Math.min(0.95, Number((revHum + 0.18).toFixed(2)));
      for (const revAssist of assistGrid) {
        const policy: PolicyConfig = {
          ...basePolicy,
          policy_id: `optimized-ai${Math.round(revAi * 100)}-hum${Math.round(revHum * 100)}-ast${Math.round(revAssist * 100)}`,
          name: `Optimized (AI ≥ ${Math.round(revAi * 100)}%, Hum ≥ ${Math.round(revHum * 100)}%)`,
          guardrails: {
            ...basePolicy.guardrails,
            min_word_count: constraints.min_word_count,
          },
          thresholds: {
            ...basePolicy.thresholds,
            review_fraction_ai: revAi,
            escalate_fraction_ai: escAi,
            review_humanizer_score: revHum,
            escalate_humanizer_score: escHum,
            review_fraction_ai_assisted: revAssist,
            protect_copy_editing: constraints.protect_copy_editing,
          },
        };

        const m = evaluateCorpus(docs, policy);
        const catchRate = m.combined_ai_catch_rate ?? 0;
        const humanTrials = m.known_human_fpr.trials;
        const fpr = humanTrials > 0 ? m.known_human_fpr.point : null;
        const fprUpper = humanTrials > 0 ? m.known_human_fpr.upper : null;
        const fprOk = fpr === null || fpr <= constraints.max_fpr + 1e-9;
        const meets = fprOk && m.review_queue_rate <= constraints.max_queue_rate + 1e-9;

        all.push({
          policy,
          fpr,
          fprUpper,
          humanTrials,
          catchRate,
          pureAi: m.pure_ai_catch_rate ?? 0,
          humanized: m.humanized_catch_rate ?? 0,
          queueRate: m.review_queue_rate,
          benignOverflag: m.benign_copy_edit_overflag_rate ?? 0,
          meets,
        });
      }
    }
  }

  const numericFpr = (r: RawEval) => r.fpr ?? 0;

  // Deduplicate identical (fpr, queueRate, catchRate) points keeping lowest benign over-flag
  const dedupMap = new Map<string, RawEval>();
  for (const c of all) {
    const key = `${(numericFpr(c) * 1000).toFixed(1)}|${(c.queueRate * 1000).toFixed(1)}|${(c.catchRate * 1000).toFixed(1)}`;
    const existing = dedupMap.get(key);
    if (
      !existing ||
      c.benignOverflag < existing.benignOverflag ||
      (c.benignOverflag === existing.benignOverflag && c.policy.thresholds.review_fraction_ai > existing.policy.thresholds.review_fraction_ai)
    ) {
      dedupMap.set(key, c);
    }
  }

  const unique = Array.from(dedupMap.values());

  // Extract non-dominated Pareto frontier on (minimize FPR, minimize queueRate, maximize catchRate)
  const frontier = unique.filter((a) => {
    const aFpr = numericFpr(a);
    return !unique.some((b) => {
      const bFpr = numericFpr(b);
      return (
        b !== a &&
        bFpr <= aFpr + 1e-9 &&
        b.queueRate <= a.queueRate + 1e-9 &&
        b.catchRate >= a.catchRate - 1e-9 &&
        (bFpr < aFpr - 1e-9 || b.queueRate < a.queueRate - 1e-9 || b.catchRate > a.catchRate + 1e-9)
      );
    });
  });

  // Sort by queueRate ascending, then catchRate ascending
  frontier.sort((a, b) => a.queueRate - b.queueRate || a.catchRate - b.catchRate);

  // Pick up to 6 well-spaced operating points (prioritizing feasible points)
  const feasible = frontier.filter((p) => p.meets);
  const infeasible = frontier.filter((p) => !p.meets);

  // Identify globally recommended feasible point: highest catchRate (ties broken by lowest FPR then lowest queue)
  const bestFeasible = [...feasible].sort(
    (a, b) => b.catchRate - a.catchRate || numericFpr(a) - numericFpr(b) || a.queueRate - b.queueRate
  )[0];

  const violationScore = (p: RawEval) => {
    const fprOver = p.fpr !== null ? Math.max(0, p.fpr - constraints.max_fpr) : 0;
    const queueOver = Math.max(0, p.queueRate - constraints.max_queue_rate);
    return fprOver * 10 + queueOver;
  };

  const selected: RawEval[] = [];
  if (feasible.length > 0) {
    if (feasible.length <= 5) {
      selected.push(...feasible);
    } else {
      const indices = new Set<number>([
        0,
        Math.floor(feasible.length * 0.25),
        Math.floor(feasible.length * 0.5),
        Math.floor(feasible.length * 0.75),
        feasible.length - 1,
      ]);
      if (bestFeasible) {
        const bestIdx = feasible.indexOf(bestFeasible);
        if (bestIdx >= 0) indices.add(bestIdx);
      }
      for (const idx of indices) {
        selected.push(feasible[idx]);
      }
    }

    // Include 1 frontier point just past constraints only if it actually improves catch rate
    if (infeasible.length > 0 && bestFeasible) {
      const highestCatch = [...infeasible]
        .filter((p) => p.catchRate > bestFeasible.catchRate + 1e-9)
        .sort((a, b) => b.catchRate - a.catchRate || violationScore(a) - violationScore(b))[0];
      if (highestCatch) selected.push(highestCatch);
    }
  } else if (infeasible.length > 0) {
    // No candidate meets all strict caps: return closest-to-constraints first plus up to 2 higher-catch options
    const byViolation = [...infeasible].sort(
      (a, b) => violationScore(a) - violationScore(b) || b.catchRate - a.catchRate
    );
    const closest = byViolation[0];
    const picked = new Set<RawEval>([closest]);
    if (infeasible.length > 1) {
      picked.add(infeasible[Math.floor(infeasible.length / 2)]);
      const highestCatch = [...infeasible].sort(
        (a, b) => b.catchRate - a.catchRate || violationScore(a) - violationScore(b)
      )[0];
      if (highestCatch) picked.add(highestCatch);
    }
    selected.push(...picked);
  }

  selected.sort((a, b) => a.queueRate - b.queueRate || a.catchRate - b.catchRate);

  return selected.map((s, idx) => {
    let tierLabel: ParetoCandidate["tier_label"] = "High Recall";
    if (!s.meets) {
      tierLabel = "Relaxed";
    } else if (s === bestFeasible) {
      tierLabel = "Balanced (Recommended)";
    } else if (s.humanTrials > 0 && s.fpr === 0) {
      tierLabel = "Strict Zero-FPR";
    } else if (idx === 0) {
      tierLabel = "Strictest";
    }

    return {
      id: s.policy.policy_id,
      tier_label: tierLabel,
      policy: s.policy,
      fpr: s.fpr,
      fpr_upper_95: s.fprUpper,
      human_trials: s.humanTrials,
      combined_catch_rate: s.catchRate,
      pure_ai_catch_rate: s.pureAi,
      humanized_catch_rate: s.humanized,
      queue_rate: s.queueRate,
      benign_overflag_rate: s.benignOverflag,
      meets_constraints: s.meets,
    };
  });
}

export interface PolicyDiffEntry {
  doc: CorpusDocument;
  from: PolicyDecision;
  to: PolicyDecision;
  new_rule_id: string;
}

export function diffPolicies(
  docs: CorpusDocument[],
  prevPolicy: PolicyConfig,
  nextPolicy: PolicyConfig
): PolicyDiffEntry[] {
  const diffs: PolicyDiffEntry[] = [];
  for (const doc of docs) {
    const a = evaluateDocument(doc, prevPolicy);
    const b = evaluateDocument(doc, nextPolicy);
    if (a.decision !== b.decision) {
      diffs.push({
        doc,
        from: a.decision,
        to: b.decision,
        new_rule_id: b.matched_rule_id,
      });
    }
  }
  return diffs;
}

/**
 * Generates a self-contained zero-dependency TypeScript evaluator snippet
 * for the exported `pangram.policy.v1.json` artifact.
 */
export function generateTypeScriptSnippet(policy: PolicyConfig): string {
  return `// Zero-dependency Pangram 4.1 policy evaluator (${policy.schema_version})
// Generated by Pangram Policy Lab
export const POLICY = ${JSON.stringify(policy, null, 2)} as const;

export type Decision = "ALLOW" | "HUMAN_REVIEW" | "ESCALATE" | "UNSCORED";

export interface PangramPredictionPayload {
  stage?: string | null;
  text?: string | null;
  fraction_ai?: number | null;
  fraction_ai_assisted?: number | null;
  windows?: Array<{ label?: string | null; is_humanized?: boolean | null; humanizer_score?: number | null } | null> | null;
}

export interface PangramBulkItemInput {
  stage?: string | null;
  result: PangramPredictionPayload | null;
}

export function evaluatePangramResult(
  input: PangramPredictionPayload | PangramBulkItemInput | null | undefined,
  opts?: { aiDisclosed?: boolean }
): { decision: Decision; ruleId: string } {
  if (!input || typeof input !== "object") {
    return { decision: "UNSCORED", ruleId: "bulk_item_failed" };
  }
  if (input.stage && input.stage !== "STAGE_SUCCESS") {
    return { decision: "UNSCORED", ruleId: "bulk_item_failed" };
  }
  const result = "result" in input ? input.result : input;
  if (!result || typeof result !== "object" || (result.stage && result.stage !== "STAGE_SUCCESS")) {
    return { decision: "UNSCORED", ruleId: "bulk_item_failed" };
  }

  const trimmed = typeof result.text === "string" ? result.text.trim() : "";
  const words = trimmed ? trimmed.split(/\\s+/).length : 0;
  if (words < POLICY.guardrails.min_word_count) {
    return { decision: "ALLOW", ruleId: "guardrail_min_words" };
  }

  const windows = Array.isArray(result.windows)
    ? result.windows.filter((w): w is NonNullable<typeof w> => Boolean(w && typeof w === "object"))
    : [];
  const anyHumanized = windows.some((w) => Boolean(w.is_humanized));
  const maxHum = windows.reduce((m, w) => Math.max(m, typeof w.humanizer_score === "number" && Number.isFinite(w.humanizer_score) ? w.humanizer_score : 0), 0);
  const aiWindows = windows.filter((w) => w.label === "AI-Generated").length;
  const fractionAi = typeof result.fraction_ai === "number" && Number.isFinite(result.fraction_ai) ? result.fraction_ai : 0;
  const fractionAiAssisted = typeof result.fraction_ai_assisted === "number" && Number.isFinite(result.fraction_ai_assisted) ? result.fraction_ai_assisted : 0;
  const t = POLICY.thresholds;

  if (t.escalate_on_humanizer && anyHumanized && maxHum >= t.escalate_humanizer_score) {
    return { decision: "ESCALATE", ruleId: "escalate_humanizer_evasion" };
  }
  if (fractionAi >= t.escalate_fraction_ai && aiWindows >= POLICY.guardrails.min_ai_windows_for_escalate) {
    return { decision: "ESCALATE", ruleId: "escalate_high_pure_ai" };
  }
  if (maxHum >= t.review_humanizer_score && (anyHumanized || maxHum >= 0.65)) {
    return { decision: "HUMAN_REVIEW", ruleId: "review_suspected_humanizer" };
  }
  if (fractionAi >= t.review_fraction_ai) {
    return { decision: "HUMAN_REVIEW", ruleId: "review_moderate_ai" };
  }
  if (!(t.protect_copy_editing && opts?.aiDisclosed) && fractionAiAssisted >= t.review_fraction_ai_assisted) {
    return { decision: "HUMAN_REVIEW", ruleId: "review_heavy_ai_assisted" };
  }
  return { decision: "ALLOW", ruleId: "allow_below_thresholds" };
}

// Usage right after Pangram v3 or Bulk API:
// const { decision, ruleId } = evaluatePangramResult(pangramItem);
// if (decision === "ESCALATE") await queuePriorityReview(docId, ruleId);
// else if (decision === "HUMAN_REVIEW") await queueReviewer(docId, ruleId);
// else if (decision === "ALLOW") await advanceSubmission(docId);
`;
}

/**
 * Generates a self-contained zero-dependency Python 3 evaluator snippet
 * for teams using Pangram's Python SDK or Bulk REST API.
 */
export function generatePythonSnippet(policy: PolicyConfig): string {
  const pyPolicyJson = JSON.stringify(policy, null, 2)
    .replace(/\\/g, "\\\\")
    .replace(/"""/g, '\\"\\"\\"');
  return `# Zero-dependency Pangram 4.1 policy evaluator (${policy.schema_version})
# Generated by Pangram Policy Lab
import json
from typing import Any, Dict, Optional

POLICY: Dict[str, Any] = json.loads("""${pyPolicyJson}""")


def evaluate_pangram_result(
    item: Optional[Dict[str, Any]],
    ai_disclosed: bool = False,
) -> Dict[str, str]:
    """Route a single Pangram v3 result or Bulk API item to ALLOW, HUMAN_REVIEW, ESCALATE, or UNSCORED."""
    if not isinstance(item, dict) or (item.get("stage") or "STAGE_SUCCESS") != "STAGE_SUCCESS":
        return {"decision": "UNSCORED", "rule_id": "bulk_item_failed"}

    result = item.get("result") if "result" in item else item
    if not isinstance(result, dict) or (result.get("stage") or "STAGE_SUCCESS") != "STAGE_SUCCESS":
        return {"decision": "UNSCORED", "rule_id": "bulk_item_failed"}

    raw_text = result.get("text")
    text = raw_text.strip() if isinstance(raw_text, str) else ""
    words = len(text.split()) if text else 0
    if words < POLICY["guardrails"]["min_word_count"]:
        return {"decision": "ALLOW", "rule_id": "guardrail_min_words"}

    raw_windows = result.get("windows")
    windows = [w for w in raw_windows if isinstance(w, dict)] if isinstance(raw_windows, list) else []
    any_humanized = any(bool(w.get("is_humanized")) for w in windows)
    max_hum = max((float(w.get("humanizer_score") or 0.0) for w in windows), default=0.0)
    ai_windows = sum(1 for w in windows if w.get("label") == "AI-Generated")

    fraction_ai = float(result.get("fraction_ai") or 0.0)
    fraction_ai_assisted = float(result.get("fraction_ai_assisted") or 0.0)
    t = POLICY["thresholds"]

    if t["escalate_on_humanizer"] and any_humanized and max_hum >= t["escalate_humanizer_score"]:
        return {"decision": "ESCALATE", "rule_id": "escalate_humanizer_evasion"}
    if fraction_ai >= t["escalate_fraction_ai"] and ai_windows >= POLICY["guardrails"]["min_ai_windows_for_escalate"]:
        return {"decision": "ESCALATE", "rule_id": "escalate_high_pure_ai"}
    if max_hum >= t["review_humanizer_score"] and (any_humanized or max_hum >= 0.65):
        return {"decision": "HUMAN_REVIEW", "rule_id": "review_suspected_humanizer"}
    if fraction_ai >= t["review_fraction_ai"]:
        return {"decision": "HUMAN_REVIEW", "rule_id": "review_moderate_ai"}
    if not (t["protect_copy_editing"] and ai_disclosed) and fraction_ai_assisted >= t["review_fraction_ai_assisted"]:
        return {"decision": "HUMAN_REVIEW", "rule_id": "review_heavy_ai_assisted"}
    return {"decision": "ALLOW", "rule_id": "allow_below_thresholds"}


# Usage right after Pangram Python SDK or GET /bulk/{id}/results:
# verdict = evaluate_pangram_result(pangram_item)
# if verdict["decision"] == "ESCALATE":
#     route_priority_review(doc_id, verdict["rule_id"])
# elif verdict["decision"] == "HUMAN_REVIEW":
#     route_human_queue(doc_id, verdict["rule_id"])
# elif verdict["decision"] == "ALLOW":
#     advance_submission(doc_id)
`;
}
