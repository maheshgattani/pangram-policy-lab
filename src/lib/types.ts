export type WindowLabel = "AI-Generated" | "AI-Assisted" | "Human Written";

export interface PredictionWindow {
  text: string;
  label: WindowLabel;
  ai_assistance_score: number;
  confidence: "High" | "Medium" | "Low";
  start_index: number;
  end_index: number;
  word_count: number;
  token_length: number;
  is_humanized?: boolean;
  humanizer_score?: number;
  calibrated_confidence?: number;
  class_probabilities?: [number, number, number];
}

export interface PredictionResult {
  stage: "STAGE_SUCCESS" | "STAGE_FAILED" | string;
  version?: string;
  text: string;
  headline: string;
  prediction: string;
  prediction_short: "AI" | "Human" | "Mixed";
  fraction_ai: number;
  fraction_ai_assisted: number;
  fraction_human: number;
  num_ai_segments: number;
  num_ai_assisted_segments: number;
  num_human_segments: number;
  windows: PredictionWindow[];
}

export interface BulkResultItem {
  index: number;
  id: string | null;
  task_id: string | null;
  stage: string;
  error: string | null;
  result: PredictionResult | null;
}

export interface BulkResultsPage {
  bulk_id: string;
  offset: number;
  limit: number;
  total_items: number;
  items: BulkResultItem[];
  failed_items?: Omit<BulkResultItem, "result">[];
}

export type GroundTruthLabel = "human" | "benign_copy_edit" | "pure_ai" | "humanized" | "unlabeled";

export interface CorpusDocument {
  id: string;
  title: string;
  cohort: "native" | "esl" | "general";
  ai_disclosed?: boolean;
  ground_truth: GroundTruthLabel;
  item: BulkResultItem;
  word_count: number;
  billable_units_p4: number;
  max_humanizer_score: number;
  any_humanized: boolean;
  ai_window_count: number;
}

export type PolicyDecision = "ALLOW" | "HUMAN_REVIEW" | "ESCALATE" | "UNSCORED";

export interface PolicyConfig {
  schema_version: "pangram.policy.v1";
  policy_id: string;
  name: string;
  auto_reject_prohibited: boolean;
  guardrails: {
    min_word_count: number;
    min_ai_windows_for_escalate: number;
  };
  thresholds: {
    review_fraction_ai: number;
    escalate_fraction_ai: number;
    review_fraction_ai_assisted: number;
    protect_copy_editing: boolean;
    review_humanizer_score: number;
    escalate_humanizer_score: number;
    escalate_on_humanizer: boolean;
  };
  actions: {
    ALLOW: string;
    HUMAN_REVIEW: string;
    ESCALATE: string;
  };
}

export interface DocumentEvaluation {
  doc: CorpusDocument;
  decision: PolicyDecision;
  matched_rule_id: string;
  rationale: string;
  flagged: boolean;
}

export interface WilsonInterval {
  point: number;
  lower: number;
  upper: number;
  successes: number;
  trials: number;
}

export interface ConfusionRow {
  label: GroundTruthLabel;
  displayName: string;
  allow: number;
  human_review: number;
  escalate: number;
  unscored: number;
  total: number;
}

export interface CostBreakdown {
  model: "pangram-4" | "pangram-3";
  scored_docs: number;
  total_words: number;
  billable_units: number;
  bulk_cost_usd: number;
  single_cost_usd: number;
  savings_usd: number;
}

export interface CorpusMetrics {
  total_docs: number;
  scored_docs: number;
  unscored_docs: number;
  guardrail_bypassed_docs: number;
  has_ground_truth: boolean;
  known_human_fpr: WilsonInterval;
  benign_copy_edit_overflag_rate: number | null;
  pure_ai_catch_rate: number | null;
  humanized_catch_rate: number | null;
  combined_ai_catch_rate: number | null;
  review_queue_count: number;
  escalate_count: number;
  review_queue_rate: number;
  allow_count: number;
  confusion: ConfusionRow[];
  cost: CostBreakdown;
  evaluations: DocumentEvaluation[];
}

export interface OptimizationConstraints {
  max_fpr: number;
  max_queue_rate: number;
  min_word_count: number;
  protect_copy_editing: boolean;
}

export interface ParetoCandidate {
  id: string;
  tier_label: "Strict Zero-FPR" | "Strictest" | "Balanced (Recommended)" | "High Recall" | "Relaxed";
  policy: PolicyConfig;
  fpr: number | null;
  fpr_upper_95: number | null;
  human_trials: number;
  combined_catch_rate: number;
  pure_ai_catch_rate: number;
  humanized_catch_rate: number;
  queue_rate: number;
  benign_overflag_rate: number;
  meets_constraints: boolean;
}
