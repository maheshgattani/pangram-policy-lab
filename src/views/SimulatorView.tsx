import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  FileJson,
  FileText,
  GitCompare,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Slider,
  StatCard,
  Switch,
  Textarea,
} from "../ui";
import { EvidenceDrawer } from "../components/EvidenceDrawer";
import { ExportPolicyModal, type ExportFormat } from "../components/ImportExportModals";
import { ParetoChart } from "../components/ParetoChart";
import { TermLink } from "../components/TermLink";
import { buildSampleBulkExportJson, parsePangramBulkJson } from "../lib/bulkParser";
import type { GlossaryTermId } from "../lib/glossary";
import {
  PRESET_POLICIES,
  diffPolicies,
  evaluateCorpus,
  optimizeParetoPolicies,
} from "../lib/policyEngine";
import { formatPct } from "../lib/stats";
import type {
  CorpusDocument,
  OptimizationConstraints,
  ParetoCandidate,
  PolicyConfig,
  PolicyDecision,
} from "../lib/types";

interface SimulatorViewProps {
  defaultCorpus: CorpusDocument[];
  onNavigateWhy: () => void;
  onOpenHelp: (term?: GlossaryTermId) => void;
}

type WizardStep = 0 | 1 | 2;
type TriageFilter = "all" | "fp" | "humanizer" | "flagged" | "flipped" | "unscored";

const PAGE_SIZE = 10;

const STEP_META: Array<{ short: string; full: string }> = [
  { short: "Data", full: "Choose Data" },
  { short: "Rules", full: "Set Safety Rules" },
  { short: "Policy", full: "Get Your Policy" },
];

const USE_CASES = [
  {
    key: "recruiting",
    title: "Hiring & Recruiting",
    tagline: "Protect real applicants & never auto-reject",
    defaultsSummary: "Defaults: 120w floor · Grammar polish allowed · Escalations stay human-only",
    description:
      "Designed for LL144 / EEOC compliance: tolerates ESL & assistive-tech editing and routes flagged answers to a recruiter.",
  },
  {
    key: "publishing",
    title: "Publishing & Journals",
    tagline: "Allow copy-editing, catch disguised AI",
    defaultsSummary: "Defaults: 150w floor · Copy-editing allowed · Disguised AI escalated",
    description:
      "Matches Nature / Elsevier / COPE norms: permits routine grammar polish while escalating undisclosed AI and humanizer tools.",
  },
  {
    key: "education",
    title: "Universities & Education",
    tagline: "Strong evidence before academic review",
    defaultsSummary: "Defaults: 200w floor · Requires 2+ AI sections · Faculty conference",
    description:
      "Prevents false accusations on short responses by requiring longer essays and multi-section evidence before review.",
  },
] as const;

const PRIORITY_MODES = [
  {
    key: "strict",
    label: "Strictest on Human Safety",
    maxFpr: 0,
    maxQueue: 0.22,
    caption: "0% human mistakes allowed · smallest review queue",
  },
  {
    key: "recommended",
    label: "Recommended Balance",
    maxFpr: 0.005,
    maxQueue: 0.3,
    caption: "≤ 0.5% human mistakes · strong AI & disguised-AI catch",
  },
  {
    key: "maximum",
    label: "Maximum AI Catch",
    maxFpr: 0.01,
    maxQueue: 0.38,
    caption: "Up to 1% human mistakes · larger review queue, highest catch",
  },
] as const;

const DECISION_BADGE: Record<PolicyDecision, "success" | "warning" | "danger" | "neutral"> = {
  ALLOW: "success",
  HUMAN_REVIEW: "warning",
  ESCALATE: "danger",
  UNSCORED: "neutral",
};

const DECISION_PLAIN: Record<PolicyDecision, string> = {
  ALLOW: "Pass",
  HUMAN_REVIEW: "Review",
  ESCALATE: "Escalate",
  UNSCORED: "Skipped",
};

const TRUTH_SHORT: Record<string, string> = {
  human: "Real Human",
  benign_copy_edit: "Grammar-Edited",
  pure_ai: "Pure AI",
  humanized: "Disguised AI",
  unlabeled: "Unlabeled",
};

export function SimulatorView({
  defaultCorpus,
  onNavigateWhy,
  onOpenHelp,
}: SimulatorViewProps) {
  const [step, setStep] = useState<WizardStep>(0);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<WizardStep>(0);
  const [corpus, setCorpus] = useState<CorpusDocument[]>(defaultCorpus);
  const [corpusSource, setCorpusSource] = useState<{ label: string; isCustom: boolean }>({
    label: "Ready Sample Batch (450 Scored Docs)",
    isCustom: false,
  });

  // Step 1 inline upload state
  const [jsonInput, setJsonInput] = useState("");
  const [csvInput, setCsvInput] = useState("");
  const [showPasteBoxes, setShowPasteBoxes] = useState(false);
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [csvWarning, setCsvWarning] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step 2 business rules state
  const [useCaseKey, setUseCaseKey] = useState<string>("publishing");
  const [priorityKey, setPriorityKey] = useState<"strict" | "recommended" | "maximum">("strict");
  const [customLimitsOpen, setCustomLimitsOpen] = useState(false);
  const [constraints, setConstraints] = useState<OptimizationConstraints>({
    max_fpr: 0,
    max_queue_rate: 0.22,
    min_word_count: 150,
    protect_copy_editing: true,
  });

  // Step 3 active policy & optional deep-dive drawers
  const [policy, setPolicy] = useState<PolicyConfig>(PRESET_POLICIES.publishing);
  const [previousPolicy, setPreviousPolicy] = useState<PolicyConfig | null>(null);
  const [quickCopied, setQuickCopied] = useState(false);
  const quickCopyTimerRef = useRef<number | null>(null);

  const [docsOpen, setDocsOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [triageFilter, setTriageFilter] = useState<TriageFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("json");

  useEffect(() => {
    return () => {
      if (quickCopyTimerRef.current !== null) {
        window.clearTimeout(quickCopyTimerRef.current);
      }
    };
  }, []);

  const openExportModal = (fmt: ExportFormat) => {
    setExportFormat(fmt);
    setExportOpen(true);
  };

  const metrics = useMemo(() => evaluateCorpus(corpus, policy), [corpus, policy]);

  const paretoCandidates = useMemo(
    () => optimizeParetoPolicies(corpus, PRESET_POLICIES[useCaseKey] ?? PRESET_POLICIES.publishing, constraints),
    [corpus, useCaseKey, constraints]
  );

  const policyDiffs = useMemo(() => {
    if (!previousPolicy) return [];
    return diffPolicies(corpus, previousPolicy, policy);
  }, [corpus, previousPolicy, policy]);

  const flippedIdSet = useMemo(() => new Set(policyDiffs.map((d) => d.doc.id)), [policyDiffs]);

  const selectedEval = useMemo(
    () => (selectedDocId ? metrics.evaluations.find((ev) => ev.doc.id === selectedDocId) ?? null : null),
    [metrics.evaluations, selectedDocId]
  );

  const effectiveTriageFilter: TriageFilter =
    triageFilter === "flipped" && policyDiffs.length === 0 ? "all" : triageFilter;

  const markRulesEdited = () => {
    setMaxUnlockedStep((prev) => (prev > 1 ? 1 : prev));
  };

  const applyNewPolicy = (next: PolicyConfig) => {
    if (next.policy_id !== policy.policy_id || JSON.stringify(next) !== JSON.stringify(policy)) {
      setPreviousPolicy(policy);
      setPolicy(next);
    }
  };

  // Step 1 handlers
  const handleUseReadySample = () => {
    setCorpus(defaultCorpus);
    setCorpusSource({
      label: "Ready Sample Batch (450 Scored Docs)",
      isCustom: false,
    });
    setUploadError(null);
    setCsvWarning(null);
    setSelectedDocId(null);
    setTriageFilter("all");
    setSearchQuery("");
    setPage(1);
    setPreviousPolicy(null);
    setMaxUnlockedStep(1);
    setStep(1);
  };

  const loadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const jsonFile = files.find(
      (f) => f.name.toLowerCase().endsWith(".json") || f.type === "application/json"
    );
    const csvFile = files.find(
      (f) => f.name.toLowerCase().endsWith(".csv") || f.type === "text/csv"
    );

    if (!jsonFile && !csvFile) {
      setUploadError("Please drop a Pangram Bulk Results .json file (and optional .csv labels file).");
      return;
    }

    try {
      const loadedNames: string[] = [];
      if (jsonFile) {
        const text = await jsonFile.text();
        setJsonInput(text);
        loadedNames.push(jsonFile.name);
      }
      if (csvFile) {
        const text = await csvFile.text();
        setCsvInput(text);
        loadedNames.push(csvFile.name);
      }
      setLoadedFileName((prev) => {
        if (jsonFile && csvFile) return `${jsonFile.name} + ${csvFile.name}`;
        if (csvFile && !jsonFile && prev && !prev.includes(csvFile.name)) return `${prev} + ${csvFile.name}`;
        return loadedNames.join(" + ");
      });
      setShowPasteBoxes(true);
      setUploadError(null);
    } catch {
      setUploadError("Could not read the selected file.");
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      await loadFiles(e.target.files);
    }
    e.target.value = "";
  };

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "copy";
    }
    if (!isDraggingFile) setIsDraggingFile(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    if (e.dataTransfer?.files?.length) {
      await loadFiles(e.dataTransfer.files);
    }
  };

  const handleFillSampleUpload = () => {
    const sampleIndices = [0, 18, 44, 232, 310, 314, 350, 358, 400, 410, 444, 447];
    const sampleDocs = sampleIndices.map((i) => defaultCorpus[i]).filter(Boolean);
    setJsonInput(buildSampleBulkExportJson(sampleDocs, sampleDocs.length));
    setCsvInput(
      [
        "id,ground_truth,cohort,ai_disclosed",
        ...sampleDocs.map((d) => `${d.id},${d.ground_truth},${d.cohort},${Boolean(d.ai_disclosed)}`),
      ].join("\n")
    );
    setLoadedFileName("pangram_bulk_sample_12docs.json");
    setShowPasteBoxes(true);
    setUploadError(null);
  };

  const handleLoadUploadedJson = () => {
    if (!jsonInput.trim()) {
      setUploadError("Upload or paste a Pangram Bulk Results JSON file first (or click 'Fill 12-Doc Sample').");
      return;
    }
    const parsed = parsePangramBulkJson(jsonInput, csvInput.trim() || undefined);
    if (!parsed.ok) {
      setUploadError(parsed.error);
      return;
    }
    setCorpus(parsed.documents);
    setCorpusSource({
      label: `Uploaded Batch (${parsed.documents.length} docs · ${parsed.bulkId})`,
      isCustom: true,
    });
    setUploadError(null);
    setCsvWarning(parsed.csvWarning ?? null);
    setSelectedDocId(null);
    setTriageFilter("all");
    setSearchQuery("");
    setPage(1);
    setPreviousPolicy(null);
    setMaxUnlockedStep(1);
    setStep(1);
  };

  // Step 2 handlers
  const handleSelectUseCase = (key: string) => {
    setUseCaseKey(key);
    markRulesEdited();
    const preset = PRESET_POLICIES[key];
    if (preset) {
      setConstraints((prev) => ({
        ...prev,
        min_word_count: preset.guardrails.min_word_count,
        protect_copy_editing: preset.thresholds.protect_copy_editing,
      }));
    }
  };

  const handleSelectPriority = (key: "strict" | "recommended" | "maximum") => {
    setPriorityKey(key);
    markRulesEdited();
    const match = PRIORITY_MODES.find((m) => m.key === key);
    if (match) {
      setConstraints((prev) => ({
        ...prev,
        max_fpr: match.maxFpr,
        max_queue_rate: match.maxQueue,
      }));
    }
  };

  const handleGeneratePolicy = () => {
    const base = PRESET_POLICIES[useCaseKey] ?? PRESET_POLICIES.publishing;
    const candidates = optimizeParetoPolicies(corpus, base, constraints);
    const recommended =
      candidates.find((c) => c.tier_label === "Balanced (Recommended)") ??
      candidates.find((c) => c.meets_constraints) ??
      candidates[0];

    const nextPolicy: PolicyConfig = recommended
      ? recommended.policy
      : {
          ...base,
          guardrails: { ...base.guardrails, min_word_count: constraints.min_word_count },
          thresholds: { ...base.thresholds, protect_copy_editing: constraints.protect_copy_editing },
        };

    setPreviousPolicy(null);
    setPolicy(nextPolicy);
    setTriageFilter("all");
    setPage(1);
    setMaxUnlockedStep(2);
    setStep(2);
  };

  // Step 3 manual adjustment helpers (inside Advanced panel)
  const updateThreshold = <K extends keyof PolicyConfig["thresholds"]>(
    key: K,
    value: PolicyConfig["thresholds"][K]
  ) => {
    setPreviousPolicy(policy);
    setPolicy((prev) => {
      const nextThresholds = { ...prev.thresholds, [key]: value };
      if (key === "review_fraction_ai" && typeof value === "number") {
        nextThresholds.escalate_fraction_ai = Math.max(nextThresholds.escalate_fraction_ai, value);
      } else if (key === "escalate_fraction_ai" && typeof value === "number") {
        nextThresholds.review_fraction_ai = Math.min(nextThresholds.review_fraction_ai, value);
      } else if (key === "review_humanizer_score" && typeof value === "number") {
        nextThresholds.escalate_humanizer_score = Math.max(nextThresholds.escalate_humanizer_score, value);
      } else if (key === "escalate_humanizer_score" && typeof value === "number") {
        nextThresholds.review_humanizer_score = Math.min(nextThresholds.review_humanizer_score, value);
      }
      return {
        ...prev,
        policy_id: "custom-manual-policy",
        name: "Custom Fine-Tuned Policy",
        thresholds: nextThresholds,
      };
    });
  };

  const updateGuardrail = <K extends keyof PolicyConfig["guardrails"]>(
    key: K,
    value: PolicyConfig["guardrails"][K]
  ) => {
    setPreviousPolicy(policy);
    setPolicy((prev) => ({
      ...prev,
      policy_id: "custom-manual-policy",
      name: "Custom Fine-Tuned Policy",
      guardrails: { ...prev.guardrails, [key]: value },
    }));
  };

  const handleQuickCopyJson = async () => {
    const jsonStr = JSON.stringify(policy, null, 2);
    const markCopied = () => {
      setQuickCopied(true);
      if (quickCopyTimerRef.current !== null) {
        window.clearTimeout(quickCopyTimerRef.current);
      }
      quickCopyTimerRef.current = window.setTimeout(() => {
        setQuickCopied(false);
        quickCopyTimerRef.current = null;
      }, 1800);
    };
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(jsonStr);
        markCopied();
        return;
      }
    } catch {
      // Fall back below
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = jsonStr;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) {
        markCopied();
        return;
      }
    } catch {
      // Fall back to export modal
    }
    openExportModal("json");
  };

  const isHumanizerSignal = (ev: (typeof metrics.evaluations)[number]) =>
    ev.doc.any_humanized ||
    ev.matched_rule_id === "review_suspected_humanizer" ||
    ev.matched_rule_id === "escalate_humanizer_evasion";

  // Triage table filtering
  const filteredEvals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return metrics.evaluations.filter((ev) => {
      if (effectiveTriageFilter === "fp") {
        if (!(ev.doc.ground_truth === "human" && ev.flagged)) return false;
      } else if (effectiveTriageFilter === "humanizer") {
        if (!isHumanizerSignal(ev)) {
          return false;
        }
      } else if (effectiveTriageFilter === "flagged") {
        if (!ev.flagged) return false;
      } else if (effectiveTriageFilter === "flipped") {
        if (!flippedIdSet.has(ev.doc.id)) return false;
      } else if (effectiveTriageFilter === "unscored") {
        if (ev.decision !== "UNSCORED" && ev.matched_rule_id !== "guardrail_min_words") return false;
      }

      if (q) {
        const hay = `${ev.doc.id} ${ev.doc.title} ${ev.matched_rule_id} ${ev.doc.ground_truth}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [metrics.evaluations, effectiveTriageFilter, searchQuery, flippedIdSet]);

  const totalPages = Math.max(1, Math.ceil(filteredEvals.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredEvals.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const fpCount = metrics.known_human_fpr.successes;
  const humanizerFlagCount = metrics.evaluations.filter(isHumanizerSignal).length;
  const unscoredOrBypassedCount = metrics.unscored_docs + metrics.guardrail_bypassed_docs;
  const hasHumanLabels = metrics.known_human_fpr.trials > 0;
  const hasAiLabels = metrics.combined_ai_catch_rate !== null;
  const lowSampleWarning = hasHumanLabels && metrics.known_human_fpr.trials < 300;
  const fprOverBudget = hasHumanLabels && metrics.known_human_fpr.point > constraints.max_fpr + 1e-9;
  const noFeasiblePareto = paretoCandidates.length > 0 && !paretoCandidates.some((c) => c.meets_constraints);

  // Present up to 3 clean policy choices on Step 3 (no scatter-plot cognitive overload)
  const simpleChoices = useMemo(() => {
    if (paretoCandidates.length <= 3) return paretoCandidates;
    const strict = paretoCandidates[0];
    const rec =
      paretoCandidates.find((c) => c.tier_label === "Balanced (Recommended)") ??
      paretoCandidates[Math.floor(paretoCandidates.length / 2)];
    const high = paretoCandidates[paretoCandidates.length - 1];
    const map = new Map<string, ParetoCandidate>();
    for (const c of [strict, rec, high]) {
      if (c) map.set(c.id, c);
    }
    return Array.from(map.values());
  }, [paretoCandidates]);

  return (
    <div className="py-6 sm:py-8">
      <Container width="lg" className="space-y-6">
        {/* Clean Top Intro + Stepper */}
        <div className="space-y-5 border-b border-border pb-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="primary">Guided Policy Builder</Badge>
                <Badge variant="neutral">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <TermLink term="zero_egress" onOpenTerm={onOpenHelp}>
                    100% Local in Browser
                  </TermLink>
                </Badge>
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
                Turn Pangram Scores Into a Ready-to-Use Policy
              </h1>
              <p className="text-sm text-text-secondary">
                Use our ready sample batch or upload your{" "}
                <TermLink term="bulk_api" onOpenTerm={onOpenHelp}>
                  Pangram Bulk JSON
                </TermLink>
                , pick how strict you want to be, and get a tested{" "}
                <TermLink term="policy_json" onOpenTerm={onOpenHelp}>
                  policy.json
                </TermLink>{" "}
                rule file without re-scanning documents.{" "}
                <button
                  type="button"
                  onClick={onNavigateWhy}
                  className="inline-flex items-center gap-1 font-semibold text-accent-text hover:underline"
                >
                  Why teams need this
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </p>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => onOpenHelp()}
              className="min-h-[44px] w-fit shrink-0 gap-2 whitespace-nowrap"
            >
              <BookOpen className="h-4 w-4" />
              Help &amp; Glossary
            </Button>
          </div>

          {/* Progressive 3-Step Bar (steps unlock as you complete prior steps) */}
          <nav aria-label="Policy builder steps" className="grid grid-cols-3 gap-2">
            {STEP_META.map((s, idx) => {
              const sIdx = idx as WizardStep;
              const isCurrent = step === sIdx;
              const isDone = idx < step;
              const isLocked = idx > maxUnlockedStep;
              return (
                <button
                  key={s.short}
                  type="button"
                  disabled={isLocked}
                  title={isLocked ? `Complete Step ${idx} first` : s.full}
                  onClick={() => {
                    if (!isLocked) {
                      setStep(sIdx);
                    }
                  }}
                  aria-current={isCurrent ? "step" : undefined}
                  aria-disabled={isLocked || undefined}
                  className={
                    isCurrent
                      ? "tint-primary flex min-h-[44px] items-center justify-center gap-2 rounded-md border px-2.5 py-2 text-xs font-bold text-accent-text sm:justify-start sm:px-3.5 sm:text-sm"
                      : isLocked
                        ? "flex min-h-[44px] cursor-not-allowed items-center justify-center gap-2 rounded-md border border-border bg-background px-2.5 py-2 text-xs font-medium text-text-tertiary opacity-60 sm:justify-start sm:px-3.5 sm:text-sm"
                        : "flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-border bg-surface px-2.5 py-2 text-xs font-semibold text-text-secondary transition-colors hover:bg-background hover:text-text-primary sm:justify-start sm:px-3.5 sm:text-sm"
                  }
                >
                  <span
                    className={
                      isCurrent || isDone
                        ? "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-[11px] font-bold text-white"
                        : "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border bg-background font-mono text-[11px] font-bold text-text-tertiary"
                    }
                  >
                    {isDone ? "✓" : idx + 1}
                  </span>
                  <span className="truncate sm:hidden">{s.short}</span>
                  <span className="hidden truncate sm:inline">{s.full}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* ================================================================= */}
        {/* STEP 1: CHOOSE OR UPLOAD SCORED DATA                               */}
        {/* ================================================================= */}
        {step === 0 && (
          <section
            aria-label="Step 1: Choose or Upload Data"
            className={
              showPasteBoxes
                ? "grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start"
                : "grid grid-cols-1 gap-6 lg:grid-cols-2"
            }
          >
            {/* Option A: Instant Ready Sample Batch */}
            <Card className="flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="success">Recommended · Instant</Badge>
                  <span className="text-xs">
                    <TermLink term="sample_batch" onOpenTerm={onOpenHelp}>
                      How this sample was built
                    </TermLink>
                  </span>
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-xl font-bold text-text-primary">
                    Use Ready Sample Batch
                  </h2>
                  <p className="text-sm text-text-secondary">
                    Try the full workflow immediately with a deterministic 450-doc synthetic fixture matching
                    Pangram 4.1&apos;s exact Bulk API format (no live API key needed).
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 rounded-md border border-border bg-background p-3.5 text-xs">
                  <div>
                    <div className="font-mono text-base font-bold text-text-primary">306</div>
                    <div className="text-text-secondary">Real Human docs (Native &amp; ESL)</div>
                  </div>
                  <div>
                    <div className="font-mono text-base font-bold text-text-primary">40</div>
                    <div className="text-text-secondary">
                      <TermLink term="ai_assisted" onOpenTerm={onOpenHelp}>
                        Grammar-edited
                      </TermLink>{" "}
                      docs
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-base font-bold text-text-primary">50</div>
                    <div className="text-text-secondary">
                      <TermLink term="pure_ai" onOpenTerm={onOpenHelp}>
                        Pure AI
                      </TermLink>{" "}
                      docs
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-base font-bold text-text-primary">50 + 4</div>
                    <div className="text-text-secondary">
                      <TermLink term="humanizer" onOpenTerm={onOpenHelp}>
                        Disguised AI
                      </TermLink>{" "}
                      + 4 too-short docs
                    </div>
                  </div>
                </div>
              </div>

              <Button
                variant="primary"
                size="lg"
                onClick={handleUseReadySample}
                className="min-h-[48px] w-full gap-2"
              >
                <Sparkles className="h-4 w-4" />
                Use Ready Sample Batch &amp; Continue
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Card>

            {/* Option B: Upload Your Own Pangram Bulk JSON */}
            <Card className="flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="neutral">Bring Your Own Data</Badge>
                  <span className="font-mono text-xs text-text-tertiary">Zero server upload</span>
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-xl font-bold text-text-primary">
                    Upload Pangram Bulk JSON
                  </h2>
                  <p className="text-sm text-text-secondary">
                    Already ran a batch on Pangram? Drag &amp; drop or choose your{" "}
                    <code className="font-mono text-xs">{"GET /bulk/{id}/results"}</code> JSON file below.
                    Everything parses locally in your browser.
                  </p>
                </div>

                {uploadError && (
                  <Alert variant="danger" title="Could not load file">
                    {uploadError}
                  </Alert>
                )}

                <div
                  data-testid="bulk-dropzone"
                  onDragEnter={handleDragEnter}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={
                    isDraggingFile
                      ? "tint-primary space-y-3 rounded-md border-2 border-dashed border-primary p-4 transition-colors"
                      : "space-y-3 rounded-md border border-dashed border-border bg-background p-4 transition-colors"
                  }
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.csv,application/json,text/csv"
                    multiple
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[44px] gap-1.5"
                    >
                      <Upload className="h-4 w-4" />
                      Choose .json File
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleFillSampleUpload}
                      className="min-h-[44px] gap-1.5"
                    >
                      <FileJson className="h-4 w-4" />
                      Fill 12-Doc Sample JSON
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
                    <span>
                      {isDraggingFile ? (
                        <strong className="font-semibold text-accent-text">
                          Drop your .json or .csv file to load locally…
                        </strong>
                      ) : loadedFileName ? (
                        <>
                          Ready: <code className="font-mono font-semibold text-text-primary">{loadedFileName}</code>
                        </>
                      ) : (
                        "Drag & drop .json (and optional .csv labels) here"
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPasteBoxes((v) => !v)}
                      className="font-semibold text-accent-text hover:underline"
                    >
                      {showPasteBoxes ? "Hide paste boxes" : "Or paste raw JSON / CSV"}
                    </button>
                  </div>
                </div>

                {showPasteBoxes && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label htmlFor="step1-bulk-json" className="block text-xs font-semibold text-text-primary">
                        Pangram Bulk Results JSON
                      </label>
                      <Textarea
                        id="step1-bulk-json"
                        rows={4}
                        value={jsonInput}
                        onChange={(e) => {
                          setJsonInput(e.target.value);
                          if (uploadError) setUploadError(null);
                        }}
                        placeholder='{"bulk_id": "bulk_123", "items": [...]}'
                        className="font-mono text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="step1-truth-csv" className="block text-xs font-semibold text-text-primary">
                        Optional Known-Labels CSV (<code className="font-mono">id,ground_truth</code>)
                      </label>
                      <Textarea
                        id="step1-truth-csv"
                        rows={2}
                        value={csvInput}
                        onChange={(e) => {
                          setCsvInput(e.target.value);
                          if (uploadError) setUploadError(null);
                        }}
                        placeholder={"id,ground_truth\ndoc-1,human\ndoc-2,pure_ai"}
                        className="font-mono text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              <Button
                variant="secondary"
                size="lg"
                onClick={handleLoadUploadedJson}
                className="min-h-[48px] w-full gap-2"
              >
                <Upload className="h-4 w-4" />
                Load My JSON &amp; Continue
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Card>
          </section>
        )}

        {/* ================================================================= */}
        {/* STEP 2: PICK BUSINESS RULES (PLAIN ENGLISH)                       */}
        {/* ================================================================= */}
        {step === 1 && (
          <section aria-label="Step 2: Set Safety Rules" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface px-4 py-3 text-xs">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <span className="font-semibold text-text-primary">Loaded Data:</span>
                <span className="text-text-secondary">{corpusSource.label}</span>
              </div>
              <button
                type="button"
                onClick={() => setStep(0)}
                className="font-semibold text-accent-text hover:underline"
              >
                Change data
              </button>
            </div>

            {csvWarning && (
              <Alert
                variant="warning"
                title="Ground-truth CSV notice"
                onDismiss={() => setCsvWarning(null)}
              >
                {csvWarning}
              </Alert>
            )}

            {/* Q1: Pick Use Case (sets domain defaults automatically) */}
            <Card className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-text-primary">
                  1. What kind of writing are you screening?
                </h2>
                <p className="text-xs text-text-secondary">
                  Automatically applies domain compliance defaults — including minimum length,{" "}
                  <TermLink term="ai_assisted" onOpenTerm={onOpenHelp}>
                    grammar copy-editing
                  </TermLink>
                  ,{" "}
                  <TermLink term="humanizer" onOpenTerm={onOpenHelp}>
                    disguised AI
                  </TermLink>{" "}
                  escalation, and{" "}
                  <TermLink term="ll144" onOpenTerm={onOpenHelp}>
                    no auto-reject
                  </TermLink>{" "}
                  safeguards.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {USE_CASES.map((uc) => {
                  const selected = useCaseKey === uc.key;
                  return (
                    <button
                      key={uc.key}
                      type="button"
                      onClick={() => handleSelectUseCase(uc.key)}
                      aria-pressed={selected}
                      className={
                        selected
                          ? "tint-primary flex flex-col justify-between gap-2.5 rounded-md border p-4 text-left transition-all"
                          : "flex flex-col justify-between gap-2.5 rounded-md border border-border bg-background p-4 text-left transition-colors hover:bg-surface"
                      }
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-text-primary">
                            {uc.title}
                          </span>
                          {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-text" />}
                        </div>
                        <span className="block text-xs font-semibold text-accent-text">{uc.tagline}</span>
                        <p className="text-xs leading-relaxed text-text-secondary">{uc.description}</p>
                      </div>
                      <div className="border-t border-border pt-2 font-mono text-[11px] text-text-tertiary">
                        {uc.defaultsSummary}
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>

            {/* Q2: Single Balanced Full-Width Priority Picker (Zero White Space) */}
            <Card className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-text-primary">
                  2. Choose your safety vs. catch priority
                </h2>
                <p className="text-xs text-text-secondary">
                  Balances avoiding{" "}
                  <TermLink term="fpr" onOpenTerm={onOpenHelp}>
                    mistakes on real humans
                  </TermLink>{" "}
                  against catching more AI and keeping your human review queue manageable.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {PRIORITY_MODES.map((lvl) => {
                  const active = priorityKey === lvl.key;
                  return (
                    <button
                      key={lvl.key}
                      type="button"
                      onClick={() => handleSelectPriority(lvl.key)}
                      aria-pressed={active}
                      className={
                        active
                          ? "tint-primary flex flex-col justify-between gap-2 rounded-md border p-4 text-left transition-all"
                          : "flex flex-col justify-between gap-2 rounded-md border border-border bg-background p-4 text-left transition-colors hover:bg-surface"
                      }
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-text-primary">
                          {lvl.label}
                        </span>
                        {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-text" />}
                      </div>
                      <p className="text-xs leading-relaxed text-text-secondary">{lvl.caption}</p>
                    </button>
                  );
                })}
              </div>

              {/* Optional Custom Overrides (Collapsed by default so Step 2 stays effortless) */}
              <div className="border-t border-border pt-3">
                <button
                  type="button"
                  onClick={() => setCustomLimitsOpen((v) => !v)}
                  aria-expanded={customLimitsOpen}
                  className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-accent-text hover:underline"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {customLimitsOpen
                      ? "Hide custom overrides"
                      : "Optional: customize review queue cap, minimum words, or grammar tolerance"}
                  </span>
                  {customLimitsOpen ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                {customLimitsOpen && (
                  <div className="mt-4 grid grid-cols-1 gap-5 rounded-md border border-border bg-background p-4 md:grid-cols-2">
                    <Slider
                      id="step2-max-queue"
                      label="Max share sent to human reviewers"
                      min={10}
                      max={40}
                      step={1}
                      value={Math.round(constraints.max_queue_rate * 100)}
                      onChange={(v) => {
                        markRulesEdited();
                        setConstraints((c) => ({ ...c, max_queue_rate: v / 100 }));
                      }}
                      formatValue={(v) => `Up to ${v}% (~${Math.round((metrics.scored_docs * v) / 100)} docs)`}
                      minLabel="10% (Lean team)"
                      maxLabel="40% (High touch)"
                    />

                    <div className="space-y-3">
                      <Slider
                        id="step2-min-words"
                        label="Automatically pass notes shorter than"
                        min={50}
                        max={250}
                        step={10}
                        value={constraints.min_word_count}
                        onChange={(v) => {
                          markRulesEdited();
                          setConstraints((c) => ({ ...c, min_word_count: v }));
                        }}
                        formatValue={(v) => `${v} words`}
                        minLabel="50w (API floor)"
                        maxLabel="250w"
                      />
                      <div className="text-[11px] text-text-tertiary">
                        Applies the{" "}
                        <TermLink term="guardrail" onOpenTerm={onOpenHelp}>
                          Minimum Word Guardrail
                        </TermLink>
                        .
                      </div>
                    </div>

                    <div className="md:col-span-2">
                      <Switch
                        checked={constraints.protect_copy_editing}
                        onChange={(checked) => {
                          markRulesEdited();
                          setConstraints((c) => ({ ...c, protect_copy_editing: checked }));
                        }}
                        label="Allow light grammar & copy-editing (Grammarly / ESL)"
                        description="Prevents flagging real authors who only polished grammar or clarity."
                      />
                    </div>
                  </div>
                )}
              </div>
            </Card>

            {/* Step 2 Navigation Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setStep(0)}
                className="min-h-[44px] gap-1.5"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Step 1
              </Button>
              <Button
                variant="primary"
                size="lg"
                onClick={handleGeneratePolicy}
                className="min-h-[48px] gap-2"
              >
                <Sparkles className="h-4 w-4" />
                Generate Recommended Policy
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* STEP 3: YOUR RECOMMENDED POLICY + OPTIONAL DEEP DIVE              */}
        {/* ================================================================= */}
        {step === 2 && (
          <section aria-label="Step 3: Recommended Policy" className="space-y-6">
            {/* Result Action Strip */}
            <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="success">Policy Ready</Badge>
                  <span className="text-xs font-medium text-text-secondary">{corpusSource.label}</span>
                </div>
                <div className="font-display text-lg font-bold text-text-primary">
                  Your Recommended Policy Rules
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setStep(1)}
                  className="min-h-[44px] gap-1.5"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Edit Rules
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleQuickCopyJson}
                  className="min-h-[44px] gap-1.5"
                >
                  {quickCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {quickCopied ? "Copied JSON" : "Copy policy.json"}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => openExportModal("json")}
                  className="min-h-[44px] gap-1.5"
                >
                  <Download className="h-4 w-4" />
                  Export / Code
                </Button>
              </div>
            </div>

            {/* Plain-English 3-Lane Policy Summary ("What happens to every document") */}
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-text-primary">
                    What This Policy Does to Every Incoming Document
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Plain-English rules compiled into <code className="font-mono">{policy.schema_version}</code>{" "}
                    (no automatic rejection).
                  </p>
                </div>
                <Badge variant="success">Never Auto-Rejects</Badge>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="tint-success space-y-1.5 rounded-md border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-text-primary">
                      1. Pass Automatically
                    </span>
                    <Badge variant="success">ALLOW</Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-text-secondary">
                    Any document below{" "}
                    <strong className="text-text-primary">
                      {Math.round(policy.thresholds.review_fraction_ai * 100)}% Pure AI
                    </strong>
                    , below{" "}
                    <strong className="text-text-primary">
                      {Math.round(policy.thresholds.review_fraction_ai_assisted * 100)}%{" "}
                      {policy.thresholds.protect_copy_editing ? "undisclosed " : ""}AI-assisted
                    </strong>
                    , and without strong disguised-AI signals — or shorter than{" "}
                    <strong className="text-text-primary">{policy.guardrails.min_word_count} words</strong>.
                  </p>
                </div>

                <div className="tint-warning space-y-1.5 rounded-md border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-text-primary">
                      2. Send to Human Reviewer
                    </span>
                    <Badge variant="warning">REVIEW</Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-text-secondary">
                    Documents with{" "}
                    <strong className="text-text-primary">
                      {Math.round(policy.thresholds.review_fraction_ai * 100) ===
                      Math.round(policy.thresholds.escalate_fraction_ai * 100)
                        ? `≥ ${Math.round(policy.thresholds.review_fraction_ai * 100)}% Pure AI`
                        : `${Math.round(policy.thresholds.review_fraction_ai * 100)}%–${Math.round(policy.thresholds.escalate_fraction_ai * 100)}% Pure AI`}
                    </strong>
                    , suspected{" "}
                    <TermLink term="humanizer" onOpenTerm={onOpenHelp}>
                      humanizer
                    </TermLink>{" "}
                    ≥ {Math.round(policy.thresholds.review_humanizer_score * 100)}%, or ≥{" "}
                    {Math.round(policy.thresholds.review_fraction_ai_assisted * 100)}%{" "}
                    {policy.thresholds.protect_copy_editing ? "undisclosed " : ""}AI-assisted text.
                  </p>
                </div>

                <div className="tint-danger space-y-1.5 rounded-md border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-text-primary">
                      3. Priority Escalation
                    </span>
                    <Badge variant="danger">ESCALATE</Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-text-secondary">
                    Documents with{" "}
                    <strong className="text-text-primary">
                      ≥ {Math.round(policy.thresholds.escalate_fraction_ai * 100)}% Pure AI
                    </strong>{" "}
                    across {policy.guardrails.min_ai_windows_for_escalate}+ sections
                    {policy.thresholds.escalate_on_humanizer
                      ? ` or high-confidence disguised AI (≥ ${Math.round(policy.thresholds.escalate_humanizer_score * 100)}%).`
                      : "."}
                  </p>
                </div>
              </div>
            </Card>

            {/* 3 Plain-English Impact Tiles (symmetrical 3-column row matching rules & options) */}
            <section aria-label="Expected Policy Results" className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <StatCard
                label={
                  <span className="inline-flex items-center gap-1">
                    Mistakes on Real Humans
                    <TermLink term="fpr" onOpenTerm={onOpenHelp} iconOnly label="Explain False Positive Rate" />
                  </span>
                }
                value={
                  hasHumanLabels ? formatPct(metrics.known_human_fpr.point, 2) : "No Labels"
                }
                delta={
                  hasHumanLabels
                    ? `Safe bound ≤ ${formatPct(metrics.known_human_fpr.upper, 2)}`
                    : "Unlabeled"
                }
                deltaTone={
                  !hasHumanLabels
                    ? "neutral"
                    : fprOverBudget
                      ? "danger"
                      : metrics.known_human_fpr.point === 0
                        ? "success"
                        : "warning"
                }
                hint={
                  hasHumanLabels ? (
                    <span>
                      {metrics.known_human_fpr.successes} of {metrics.known_human_fpr.trials} real human docs
                      wrongly flagged{" "}
                      <span className="whitespace-nowrap">
                        (
                        <TermLink term="wilson_ci" onOpenTerm={onOpenHelp}>
                          why safe bound?
                        </TermLink>
                        )
                      </span>
                    </span>
                  ) : (
                    "Add known human rows to your id,ground_truth CSV in Step 1 to measure mistakes"
                  )
                }
                icon={<ShieldCheck className="h-4 w-4" />}
              />

              <StatCard
                label={
                  <span className="inline-flex items-center gap-1">
                    AI &amp; Disguised AI Caught
                    <TermLink term="pure_ai" onOpenTerm={onOpenHelp} iconOnly label="Explain Pure AI vs Disguised AI" />
                  </span>
                }
                value={formatPct(metrics.combined_ai_catch_rate, 1)}
                delta={
                  metrics.humanized_catch_rate !== null
                    ? `Disguised: ${formatPct(metrics.humanized_catch_rate, 0)}`
                    : metrics.pure_ai_catch_rate !== null
                      ? `Pure AI: ${formatPct(metrics.pure_ai_catch_rate, 0)}`
                      : "Unlabeled"
                }
                deltaTone={
                  metrics.combined_ai_catch_rate === null
                    ? "neutral"
                    : metrics.combined_ai_catch_rate >= 0.85
                      ? "success"
                      : "warning"
                }
                hint={
                  hasAiLabels
                    ? metrics.pure_ai_catch_rate !== null && metrics.humanized_catch_rate !== null
                      ? `Catches ${formatPct(metrics.pure_ai_catch_rate, 0)} of Pure AI & ${formatPct(metrics.humanized_catch_rate, 0)} of Disguised AI`
                      : metrics.pure_ai_catch_rate !== null
                        ? `Catches ${formatPct(metrics.pure_ai_catch_rate, 0)} of labeled Pure AI docs`
                        : `Catches ${formatPct(metrics.humanized_catch_rate, 0)} of labeled Disguised AI docs`
                    : "Upload known AI labels in Step 1 to measure catch rate"
                }
                icon={<Sparkles className="h-4 w-4" />}
              />

              <StatCard
                label="Sent to Human Reviewers"
                value={formatPct(metrics.review_queue_rate, 1)}
                delta={`${metrics.review_queue_count} / ${metrics.scored_docs} docs`}
                deltaTone={metrics.review_queue_rate > constraints.max_queue_rate + 1e-9 ? "warning" : "primary"}
                hint={
                  metrics.benign_copy_edit_overflag_rate !== null
                    ? `${metrics.escalate_count} escalated · Grammar-edited docs flagged: ${formatPct(metrics.benign_copy_edit_overflag_rate, 1)}`
                    : `${metrics.escalate_count} escalated · ${metrics.unscored_docs} skipped`
                }
                icon={<SlidersHorizontal className="h-4 w-4" />}
              />
            </section>

            {/* Helpful Contextual Banners */}
            {policyDiffs.length > 0 && (
              <Alert
                variant="info"
                title={`Switching options changed ${policyDiffs.length} document${policyDiffs.length === 1 ? "" : "s"}`}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setDocsOpen(true);
                      setTriageFilter("flipped");
                      setPage(1);
                    }}
                  >
                    <GitCompare className="h-3.5 w-3.5" />
                    See Which Docs Changed
                  </Button>
                }
              >
                Click <strong>See Which Docs Changed</strong> to inspect the exact borderline documents that
                moved between Pass, Review, and Escalate.
              </Alert>
            )}

            {!hasAiLabels && (
              <Alert variant="info" title="Using domain preset defaults (no labeled AI examples uploaded)">
                Because this batch has no labeled AI ground-truth rows, your selected domain preset and
                guardrails were applied directly. Upload an <code className="font-mono">id,ground_truth</code>{" "}
                CSV in Step 1 to unlock automatic Pareto tradeoff search and catch-rate calibration.
              </Alert>
            )}

            {noFeasiblePareto && (
              <Alert
                variant="warning"
                title="No cutoff satisfies both strict limits simultaneously"
              >
                Every threshold combination on this batch exceeds either your{" "}
                <strong className="text-text-primary">{formatPct(constraints.max_fpr, 2)}</strong> human-mistake cap
                or your <strong className="text-text-primary">{Math.round(constraints.max_queue_rate * 100)}%</strong>{" "}
                review-queue cap. We selected the closest compromise — compare the relaxed options below or adjust
                your limits in Step 2.
              </Alert>
            )}

            {lowSampleWarning && (
              <Alert variant="warning" title={`Small human sample (${metrics.known_human_fpr.trials} real human docs)`}>
                With fewer than 300 known-human documents, the{" "}
                <TermLink term="wilson_ci" onOpenTerm={onOpenHelp}>
                  statistical safety margin
                </TermLink>{" "}
                remains wide ({formatPct(metrics.known_human_fpr.upper, 2)}). For production rollout
                confidence, test at least 300 real human examples.
              </Alert>
            )}

            {/* Simple 3-Option Tradeoff Picker */}
            {metrics.has_ground_truth && simpleChoices.length > 1 && (
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-text-primary">
                      Compare Recommended Tradeoff Options
                    </h2>
                    <p className="text-xs text-text-secondary">
                      Pick a stricter or higher-catch rule set — calculated automatically via{" "}
                      <TermLink term="pareto" onOpenTerm={onOpenHelp}>
                        optimal tradeoff search
                      </TermLink>
                      .
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {simpleChoices.map((c) => {
                    const active = policy.policy_id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => applyNewPolicy(c.policy)}
                        aria-pressed={active}
                        className={
                          active
                            ? "tint-primary flex flex-col gap-2 rounded-md border p-4 text-left"
                            : "flex flex-col gap-2 rounded-md border border-border bg-background p-4 text-left transition-colors hover:bg-surface"
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-text-primary">
                            {c.tier_label}
                          </span>
                          <Badge
                            variant={
                              !c.meets_constraints
                                ? "warning"
                                : c.fpr === null
                                  ? "neutral"
                                  : c.fpr === 0
                                    ? "success"
                                    : "primary"
                            }
                          >
                            {c.fpr !== null ? `${formatPct(c.fpr, 2)} mistakes` : "No human labels"}
                          </Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
                          <div>
                            <div className="text-[11px] text-text-tertiary">AI Caught</div>
                            <div className="font-bold text-text-primary">
                              {formatPct(c.combined_catch_rate, 0)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] text-text-tertiary">Review Queue</div>
                            <div className="font-bold text-text-primary">
                              {formatPct(c.queue_rate, 1)}
                            </div>
                          </div>
                        </div>
                        <div className="text-[11px] text-text-secondary">
                          Review if AI ≥ {Math.round(c.policy.thresholds.review_fraction_ai * 100)}% or
                          Disguised AI ≥ {Math.round(c.policy.thresholds.review_humanizer_score * 100)}%
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Next Step: How to Put This Policy Into Production */}
            <Card className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-text-primary">
                    Next: Put This Policy Into Production
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Run the exported evaluator right after your Pangram <code className="font-mono">v3</code> or
                    Bulk API call — no extra API round-trips required.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openExportModal("json")}
                    className="min-h-[40px] gap-1.5"
                  >
                    <FileJson className="h-4 w-4" />
                    policy.json
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openExportModal("py")}
                    className="min-h-[40px] gap-1.5"
                  >
                    <Download className="h-4 w-4" />
                    Python Code
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openExportModal("ts")}
                    className="min-h-[40px] gap-1.5"
                  >
                    <Download className="h-4 w-4" />
                    TypeScript Code
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-md border border-border bg-background p-3.5">
                  <div className="font-display text-xs font-bold text-text-primary">
                    1. Version &amp; Sign Off
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                    Commit <code className="font-mono">policy.json</code> to Git so legal, compliance, or
                    editorial leads have an auditable record of exact thresholds and{" "}
                    <code className="font-mono">auto_reject_prohibited: true</code>.
                  </p>
                </div>

                <div className="rounded-md border border-border bg-background p-3.5">
                  <div className="font-display text-xs font-bold text-text-primary">
                    2. Evaluate Every Pangram Response
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                    Drop the zero-dependency Python or TypeScript function into your ATS, LMS, or journal
                    backend and pass each Pangram result object directly into it.
                  </p>
                </div>

                <div className="rounded-md border border-border bg-background p-3.5">
                  <div className="font-display text-xs font-bold text-text-primary">
                    3. Route &amp; Re-Calibrate Over Time
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                    Advance <code className="font-mono">ALLOW</code>, queue{" "}
                    <code className="font-mono">HUMAN_REVIEW</code> with highlighted passages, and escalate{" "}
                    <code className="font-mono">ESCALATE</code>. Swap <code className="font-mono">policy.json</code>{" "}
                    whenever your corpus changes.
                  </p>
                </div>
              </div>
            </Card>

            {/* Collapsible Panel A: Inspect Flagged & Sample Documents */}
            <Card className="space-y-4">
              <button
                type="button"
                onClick={() => setDocsOpen((v) => !v)}
                aria-expanded={docsOpen}
                className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left"
              >
                <div>
                  <div className="font-display text-base font-bold text-text-primary">
                    Inspect Individual Documents &amp; Highlighted Passages ({metrics.total_docs})
                  </div>
                  <p className="text-xs text-text-secondary">
                    See which exact sentences triggered a flag (great for auditing mistakes or disguised AI).
                  </p>
                </div>
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-text-secondary">
                  {docsOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </span>
              </button>

              {docsOpen && (
                <div className="space-y-4 border-t border-border pt-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Document filters">
                      {(
                        [
                          { key: "all", label: `All (${metrics.total_docs})` },
                          { key: "fp", label: `Human Mistakes (${fpCount})` },
                          { key: "humanizer", label: `Disguised AI (${humanizerFlagCount})` },
                          { key: "flagged", label: `Sent to Review (${metrics.review_queue_count})` },
                          ...(policyDiffs.length > 0
                            ? [{ key: "flipped" as const, label: `Changed (${policyDiffs.length})` }]
                            : []),
                          { key: "unscored", label: `Too Short / Skipped (${unscoredOrBypassedCount})` },
                        ] as Array<{ key: TriageFilter; label: string }>
                      ).map((chip) => {
                        const active = effectiveTriageFilter === chip.key;
                        return (
                          <button
                            key={chip.key}
                            type="button"
                            onClick={() => {
                              setTriageFilter(chip.key);
                              setPage(1);
                            }}
                            aria-pressed={active}
                            className={
                              active
                                ? "min-h-[38px] rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-white"
                                : "min-h-[38px] rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-text-secondary hover:text-text-primary"
                            }
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative w-full sm:w-64">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setPage(1);
                        }}
                        placeholder="Search document or ID…"
                        aria-label="Filter documents"
                        className="field-focus min-h-[44px] w-full rounded-md border border-border bg-background py-2 pl-9 pr-9 text-sm text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          aria-label="Clear search"
                          onClick={() => {
                            setSearchQuery("");
                            setPage(1);
                          }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-text-tertiary hover:text-text-primary"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {pageRows.length === 0 ? (
                    <div className="rounded-md border border-border bg-background p-6 text-center text-sm text-text-secondary">
                      No documents match this filter.{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setTriageFilter("all");
                          setSearchQuery("");
                        }}
                        className="font-semibold text-accent-text hover:underline"
                      >
                        Show all ({metrics.total_docs})
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table aria-label="Document triage table" className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wide text-text-tertiary">
                            <th className="py-2 pr-3">Document (click to read highlights)</th>
                            <th className="hidden px-2 py-2 sm:table-cell">Actual Type</th>
                            <th className="px-2 py-2 text-right">AI / Disguised</th>
                            <th className="py-2 pl-2 text-right">Outcome</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {pageRows.map((ev) => {
                            const res = ev.doc.item.result;
                            return (
                              <tr
                                key={ev.doc.id}
                                tabIndex={0}
                                onClick={() => setSelectedDocId(ev.doc.id)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setSelectedDocId(ev.doc.id);
                                  }
                                }}
                                className="cursor-pointer transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                              >
                                <td className="py-3 pr-3">
                                  <button
                                    type="button"
                                    tabIndex={-1}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedDocId(ev.doc.id);
                                    }}
                                    className="line-clamp-1 text-left font-semibold text-text-primary hover:text-accent-text hover:underline"
                                  >
                                    {ev.doc.title}
                                  </button>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-text-tertiary">
                                    <span>{ev.doc.id}</span>
                                    <span>·</span>
                                    <span>{ev.doc.word_count} words</span>
                                    <span className="sm:hidden">· {TRUTH_SHORT[ev.doc.ground_truth]}</span>
                                  </div>
                                </td>
                                <td className="hidden px-2 py-3 sm:table-cell">
                                  <Badge variant="neutral">{TRUTH_SHORT[ev.doc.ground_truth]}</Badge>
                                </td>
                                <td className="px-2 py-3 text-right font-mono tabular-nums text-text-secondary">
                                  {ev.decision !== "UNSCORED" && res ? (
                                    <span>
                                      <strong className="text-text-primary">
                                        {Math.round(res.fraction_ai * 100)}%
                                      </strong>{" "}
                                      / {Math.round(ev.doc.max_humanizer_score * 100)}%
                                    </span>
                                  ) : (
                                    "—"
                                  )}
                                </td>
                                <td className="py-3 pl-2 text-right">
                                  <Badge variant={DECISION_BADGE[ev.decision]}>
                                    {DECISION_PLAIN[ev.decision]}
                                  </Badge>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-text-secondary">
                      <span>
                        Showing {(safePage - 1) * PAGE_SIZE + 1}–
                        {Math.min(safePage * PAGE_SIZE, filteredEvals.length)} of {filteredEvals.length}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={safePage <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className="min-h-[40px]"
                        >
                          <ChevronLeft className="h-4 w-4" />
                          Prev
                        </Button>
                        <span className="px-2 font-mono tabular-nums">
                          {safePage} / {totalPages}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={safePage >= totalPages}
                          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                          className="min-h-[40px]"
                        >
                          Next
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Card>

            {/* Collapsible Panel B: Technical Deep Dive (Pareto Chart + Confusion Matrix + Manual Knobs) */}
            <Card className="space-y-4">
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                aria-expanded={advancedOpen}
                className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left"
              >
                <div>
                  <div className="font-display text-base font-bold text-text-primary">
                    Advanced: Tradeoff Chart, Full Breakdown Table &amp; Manual Threshold Knobs
                  </div>
                  <p className="text-xs text-text-secondary">
                    Optional engineering view — inspect the tradeoff chart, full breakdown table, or fine-tune
                    raw Pangram 4.1 cutoffs manually.
                  </p>
                </div>
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-text-secondary">
                  {advancedOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </span>
              </button>

              {advancedOpen && (
                <div className="space-y-6 border-t border-border pt-5">
                  {metrics.has_ground_truth && paretoCandidates.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-sm font-bold text-text-primary">
                          Best Tradeoff Curve (Review Load vs. AI Catch Rate)
                        </h3>
                        <Badge variant="primary" className="shrink-0 whitespace-nowrap">
                          {paretoCandidates.length} best options
                        </Badge>
                      </div>
                      <ParetoChart
                        candidates={paretoCandidates}
                        activePolicy={policy}
                        constraints={constraints}
                        onSelectCandidate={(c) => applyNewPolicy(c.policy)}
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    {/* Breakdown Table */}
                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-bold text-text-primary">
                        Full Routing Breakdown (Confusion Matrix)
                      </h3>
                      <div className="overflow-x-auto rounded-md border border-border bg-background p-3">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wide text-text-tertiary">
                              <th className="py-2 pr-3">Actual Type</th>
                              <th className="px-2 py-2 text-right">Pass</th>
                              <th className="px-2 py-2 text-right">Review</th>
                              <th className="px-2 py-2 text-right">Escalate</th>
                              {metrics.unscored_docs > 0 && (
                                <th className="px-2 py-2 text-right">Skipped</th>
                              )}
                              <th className="py-2 pl-2 text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border font-mono tabular-nums">
                            {metrics.confusion.map((row) => (
                              <tr key={row.label}>
                                <td className="py-2 pr-3 font-body font-semibold text-text-primary">
                                  {TRUTH_SHORT[row.label] ?? row.displayName}
                                </td>
                                <td className="px-2 py-2 text-right text-success">{row.allow}</td>
                                <td className="px-2 py-2 text-right text-warning">{row.human_review}</td>
                                <td className="px-2 py-2 text-right text-danger">{row.escalate}</td>
                                {metrics.unscored_docs > 0 && (
                                  <td className="px-2 py-2 text-right text-text-tertiary">{row.unscored}</td>
                                )}
                                <td className="py-2 pl-2 text-right font-bold text-text-primary">
                                  {row.total}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Manual Fine-Tune Knobs */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-sm font-bold text-text-primary">
                          Manual Threshold Fine-Tuning
                        </h3>
                        <button
                          type="button"
                          onClick={handleGeneratePolicy}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-accent-text hover:underline"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Reset to Recommended
                        </button>
                      </div>

                      <div className="space-y-3 rounded-md border border-border bg-background p-4">
                        <Slider
                          id="adv-rev-ai"
                          label="Send to Review: Pure AI cutoff"
                          min={15}
                          max={85}
                          step={1}
                          value={Math.round(policy.thresholds.review_fraction_ai * 100)}
                          onChange={(v) => updateThreshold("review_fraction_ai", v / 100)}
                          formatValue={(v) => `≥ ${v}%`}
                        />
                        <Slider
                          id="adv-esc-ai"
                          label="Escalate: Pure AI cutoff"
                          min={35}
                          max={95}
                          step={1}
                          value={Math.round(policy.thresholds.escalate_fraction_ai * 100)}
                          onChange={(v) => updateThreshold("escalate_fraction_ai", v / 100)}
                          formatValue={(v) => `≥ ${v}%`}
                        />
                        <Slider
                          id="adv-rev-hum"
                          label="Review: Disguised AI (humanizer) cutoff"
                          min={35}
                          max={90}
                          step={1}
                          value={Math.round(policy.thresholds.review_humanizer_score * 100)}
                          onChange={(v) => updateThreshold("review_humanizer_score", v / 100)}
                          formatValue={(v) => `≥ ${v}%`}
                        />
                        {policy.thresholds.escalate_on_humanizer && (
                          <Slider
                            id="adv-esc-hum"
                            label="Escalate: Disguised AI (humanizer) cutoff"
                            min={45}
                            max={95}
                            step={1}
                            value={Math.round(policy.thresholds.escalate_humanizer_score * 100)}
                            onChange={(v) => updateThreshold("escalate_humanizer_score", v / 100)}
                            formatValue={(v) => `≥ ${v}%`}
                          />
                        )}
                        <Slider
                          id="adv-rev-assist"
                          label="Review: AI-assisted (copy-edit) cutoff"
                          min={40}
                          max={98}
                          step={1}
                          value={Math.round(policy.thresholds.review_fraction_ai_assisted * 100)}
                          onChange={(v) => updateThreshold("review_fraction_ai_assisted", v / 100)}
                          formatValue={(v) => `≥ ${v}%`}
                        />
                        <Slider
                          id="adv-min-words"
                          label="Minimum word floor"
                          min={50}
                          max={300}
                          step={10}
                          value={policy.guardrails.min_word_count}
                          onChange={(v) => updateGuardrail("min_word_count", v)}
                          formatValue={(v) => `${v} words`}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </Card>
          </section>
        )}
      </Container>

      <EvidenceDrawer
        evaluation={selectedEval}
        onClose={() => setSelectedDocId(null)}
        onOpenHelp={onOpenHelp}
      />

      <ExportPolicyModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        policy={policy}
        initialFormat={exportFormat}
      />
    </div>
  );
}
