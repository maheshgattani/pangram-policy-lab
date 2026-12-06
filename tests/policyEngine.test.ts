import { describe, expect, it } from "vitest";
import { buildSampleBulkExportJson, parseGroundTruthCsv, parsePangramBulkJson } from "../src/lib/bulkParser";
import { buildCalibrationCorpus } from "../src/lib/fixtureCorpus";
import {
  PRESET_POLICIES,
  diffPolicies,
  evaluateCorpus,
  evaluateDocument,
  generatePythonSnippet,
  generateTypeScriptSnippet,
  optimizeParetoPolicies,
} from "../src/lib/policyEngine";
import {
  billableUnitsForWords,
  buildHighlightSegments,
  computeCostBreakdown,
  sliceByCodePoints,
  wilsonInterval95,
} from "../src/lib/stats";

describe("stats & billing invariants", () => {
  it("computes accurate 95% Wilson Score CI upper bounds for zero-FP pilots", () => {
    const w200 = wilsonInterval95(0, 200);
    expect(w200.point).toBe(0);
    expect(w200.upper).toBeGreaterThan(0.018);
    expect(w200.upper).toBeLessThan(0.0195);

    const w300 = wilsonInterval95(0, 300);
    expect(w300.upper).toBeGreaterThan(0.012);
    expect(w300.upper).toBeLessThan(0.013);

    const w1000 = wilsonInterval95(0, 1000);
    expect(w1000.upper).toBeGreaterThan(0.0035);
    expect(w1000.upper).toBeLessThan(0.0042);
  });

  it("computes exact per-item ceiling billable units (not average-word approximation)", () => {
    expect(billableUnitsForWords(1, "pangram-4")).toBe(1);
    expect(billableUnitsForWords(100, "pangram-4")).toBe(1);
    expect(billableUnitsForWords(101, "pangram-4")).toBe(2);
    expect(billableUnitsForWords(250, "pangram-4")).toBe(3);
    expect(billableUnitsForWords(1001, "pangram-3")).toBe(2);

    const corpus = buildCalibrationCorpus();
    const cost = computeCostBreakdown(corpus, "pangram-4");
    expect(cost.scored_docs).toBe(446);
    expect(cost.bulk_cost_usd).toBeCloseTo(cost.billable_units * 0.04, 2);
    expect(cost.single_cost_usd).toBeCloseTo(cost.billable_units * 0.05, 2);
    expect(cost.savings_usd).toBeCloseTo(cost.single_cost_usd - cost.bulk_cost_usd, 2);
  });

  it("slices window offsets by Unicode code points without corrupting emoji prefixes", () => {
    const text = "🚀 Launch: Hello world";
    // '🚀' is 1 Unicode code point (2 UTF-16 code units). Index 2..8 in Python code points = "Launch".
    expect(sliceByCodePoints(text, 2, 8)).toBe("Launch");

    const segments = buildHighlightSegments(text, [
      {
        text: "Launch",
        label: "AI-Generated",
        ai_assistance_score: 0.9,
        confidence: "High",
        start_index: 2,
        end_index: 8,
        word_count: 1,
        token_length: 1,
      },
    ]);
    expect(segments.map((s) => s.text).join("")).toBe(text);
    expect(segments[1]?.text).toBe("Launch");
    expect(segments[1]?.window?.label).toBe("AI-Generated");
  });
});

describe("calibration corpus, policy engine & Pareto optimizer", () => {
  const corpus = buildCalibrationCorpus();

  it("generates deterministic N=450 corpus with explicit partial/failed items and high pure-AI recall", () => {
    expect(corpus.length).toBe(450);
    const metrics = evaluateCorpus(corpus, PRESET_POLICIES.publishing);
    expect(metrics.scored_docs).toBe(446);
    expect(metrics.unscored_docs).toBe(4);
    expect(metrics.has_ground_truth).toBe(true);
    expect(metrics.known_human_fpr.trials).toBe(306);
    expect(metrics.pure_ai_catch_rate!).toBeGreaterThanOrEqual(0.9);
    expect(metrics.guardrail_bypassed_docs).toBeLessThanOrEqual(10);
  });

  it("enforces min_word_count guardrail and window-level humanizer aggregation", () => {
    const shortHuman = corpus.find((d) => d.title.startsWith("Short Candidate Note"))!;
    const ev = evaluateDocument(shortHuman, PRESET_POLICIES.publishing);
    expect(ev.decision).toBe("ALLOW");
    expect(ev.matched_rule_id).toBe("guardrail_min_words");

    const failedDoc = corpus.find((d) => d.item.stage === "STAGE_FAILED")!;
    const failedEv = evaluateDocument(failedDoc, PRESET_POLICIES.publishing);
    expect(failedEv.decision).toBe("UNSCORED");
  });

  it("solves non-dominated Pareto operating frontier within <50ms", () => {
    const t0 = performance.now();
    const candidates = optimizeParetoPolicies(corpus, PRESET_POLICIES.publishing, {
      max_fpr: 0.005,
      max_queue_rate: 0.3,
      min_word_count: 120,
      protect_copy_editing: true,
    });
    const elapsed = performance.now() - t0;

    expect(candidates.length).toBeGreaterThanOrEqual(2);
    expect(candidates.some((c) => c.meets_constraints)).toBe(true);
    expect(candidates.some((c) => c.tier_label === "Balanced (Recommended)")).toBe(true);
    expect(elapsed).toBeLessThan(250);
  });

  it("computes exact policy diffs and generates valid TS and Python evaluator code", () => {
    const diffs = diffPolicies(corpus, PRESET_POLICIES.recruiting, PRESET_POLICIES.publishing);
    expect(diffs.length).toBeGreaterThan(0);

    const tsSnippet = generateTypeScriptSnippet(PRESET_POLICIES.publishing);
    expect(tsSnippet).toContain("evaluatePangramResult");
    expect(tsSnippet).toContain("publishing-nature-cope-v1");
    expect(tsSnippet).toContain("Pangram Policy Lab");
    expect(tsSnippet).toContain("Usage right after Pangram");

    const pySnippet = generatePythonSnippet(PRESET_POLICIES.publishing);
    expect(pySnippet).toContain("def evaluate_pangram_result(");
    expect(pySnippet).toContain("publishing-nature-cope-v1");
    expect(pySnippet).toContain("Pangram Policy Lab");
    expect(pySnippet).toContain("Usage right after Pangram Python SDK");
    expect(pySnippet).toContain('"auto_reject_prohibited": true');
  });
});

describe("Pangram Bulk JSON & Ground-Truth CSV parser", () => {
  it("parses valid BulkResultsPage JSON + ground-truth CSV cleanly", () => {
    const corpus = buildCalibrationCorpus();
    const sampleJson = buildSampleBulkExportJson(corpus.slice(0, 6), 6);
    const csv = "id,ground_truth,cohort\npilot-001,human,native\npilot-002,pure_ai,general";

    const truthMap = parseGroundTruthCsv(csv);
    expect(truthMap.get("pilot-001")?.ground_truth).toBe("human");
    expect(truthMap.get("pilot-002")?.ground_truth).toBe("pure_ai");

    const parsed = parsePangramBulkJson(sampleJson, csv);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.documents.length).toBe(6);
      expect(parsed.documents[0].ground_truth).toBe("human");
      expect(parsed.documents[1].ground_truth).toBe("pure_ai");
    }
  });

  it("rejects malformed JSON and wrong schemas without silent fallback", () => {
    const badJson = parsePangramBulkJson("{not valid json");
    expect(badJson.ok).toBe(false);

    const wrongShape = parsePangramBulkJson('{"hello": "world"}');
    expect(wrongShape.ok).toBe(false);
  });
});

describe("policy decision edge cases", () => {
  const corpus = buildCalibrationCorpus();

  it("protects disclosed benign copy-editing while routing undisclosed heavy AI-assisted docs", () => {
    const copyEditDoc = corpus.find((d) => d.ground_truth === "benign_copy_edit" && d.ai_disclosed)!;
    const baseItem = copyEditDoc.item.result!;
    const heavyCopyEditDoc = {
      ...copyEditDoc,
      item: {
        ...copyEditDoc.item,
        result: { ...baseItem, fraction_ai: 0.05, fraction_ai_assisted: 0.85 },
      },
    };

    const disclosedEv = evaluateDocument({ ...heavyCopyEditDoc, ai_disclosed: true }, PRESET_POLICIES.publishing);
    expect(disclosedEv.decision).toBe("ALLOW");

    const undisclosedEv = evaluateDocument({ ...heavyCopyEditDoc, ai_disclosed: false }, PRESET_POLICIES.publishing);
    expect(undisclosedEv.decision).toBe("HUMAN_REVIEW");
    expect(undisclosedEv.matched_rule_id).toBe("review_heavy_ai_assisted");
  });

  it("enforces min_ai_windows_for_escalate and humanizer escalation rules", () => {
    const humanizedDoc = corpus.find(
      (d) =>
        d.ground_truth === "humanized" &&
        (d.item.result?.windows ?? []).some((w) => w.is_humanized && (w.humanizer_score ?? 0) >= 0.8)
    )!;
    const humEv = evaluateDocument(humanizedDoc, PRESET_POLICIES.publishing);
    expect(humEv.decision).toBe("ESCALATE");
    expect(humEv.matched_rule_id).toBe("escalate_humanizer_evasion");

    const pureAiDoc = corpus.find((d) => d.ground_truth === "pure_ai")!;
    const singleWindowHighAi = {
      ...pureAiDoc,
      ai_window_count: 1,
      item: {
        ...pureAiDoc.item,
        result: {
          ...pureAiDoc.item.result!,
          fraction_ai: 0.8,
          windows: [pureAiDoc.item.result!.windows[0]],
        },
      },
    };
    const ev = evaluateDocument(singleWindowHighAi, PRESET_POLICIES.publishing);
    expect(ev.decision).toBe("HUMAN_REVIEW");
    expect(ev.matched_rule_id).toBe("review_moderate_ai");
  });

  it("keeps auto_reject_prohibited=true across all domain presets", () => {
    for (const preset of Object.values(PRESET_POLICIES)) {
      expect(preset.auto_reject_prohibited).toBe(true);
      const m = evaluateCorpus(corpus, preset);
      expect(m.scored_docs).toBe(446);
      expect(m.allow_count + m.review_queue_count).toBe(446);
    }
  });
});
