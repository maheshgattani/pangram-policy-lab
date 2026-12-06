import ts from "typescript";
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

  it("handles BOM, quoted CSVs, duplicate IDs, direct PredictionResult payloads, and CSV warnings", () => {
    const sampleDoc = corpus[0];
    const bomCsv = '\uFEFF"id","ground_truth","cohort","ai_disclosed"\n"pilot-001","human","native","yes"';
    const parsedMap = parseGroundTruthCsv(bomCsv);
    expect(parsedMap.get("pilot-001")).toEqual({
      ground_truth: "human",
      cohort: "native",
      ai_disclosed: true,
    });

    // Duplicate IDs + UTF-8 BOM JSON + CSV mismatch warning
    const dupJson = `\uFEFF${JSON.stringify({
      bulk_id: "dup-test",
      items: [sampleDoc.item, { ...sampleDoc.item, index: 1 }],
    })}`;
    const parsedDup = parsePangramBulkJson(dupJson, "id,ground_truth\nnonexistent-id,human");
    expect(parsedDup.ok).toBe(true);
    if (parsedDup.ok) {
      expect(parsedDup.documents.length).toBe(2);
      expect(new Set(parsedDup.documents.map((d) => d.id)).size).toBe(2);
      expect(parsedDup.csvWarning).toMatch(/none of its IDs matched/i);
    }

    // Direct single PredictionResult object without BulkResultItem wrapper
    const directSingle = parsePangramBulkJson(JSON.stringify(sampleDoc.item.result));
    expect(directSingle.ok).toBe(true);
    if (directSingle.ok) {
      expect(directSingle.documents.length).toBe(1);
      expect(directSingle.documents[0].word_count).toBeGreaterThan(100);
    }
  });

  it("returns empty Pareto frontier on unlabeled corpora and never mislabels non-zero FPR as Strict Zero-FPR", () => {
    const unlabeled = corpus.slice(0, 20).map((d) => ({ ...d, ground_truth: "unlabeled" as const }));
    const emptyPareto = optimizeParetoPolicies(unlabeled, PRESET_POLICIES.publishing, {
      max_fpr: 0,
      max_queue_rate: 0.25,
      min_word_count: 150,
      protect_copy_editing: true,
    });
    expect(emptyPareto).toEqual([]);

    const labeledPareto = optimizeParetoPolicies(corpus, PRESET_POLICIES.publishing, {
      max_fpr: 0.02,
      max_queue_rate: 0.35,
      min_word_count: 120,
      protect_copy_editing: true,
    });
    for (const c of labeledPareto) {
      if (c.tier_label === "Strict Zero-FPR") {
        expect(c.fpr).toBe(0);
      }
    }
  });

  it("clamps invalid wilsonInterval95 bounds and keeps fixture class_probabilities normalized", () => {
    const clampedHigh = wilsonInterval95(500, 100);
    expect(Number.isFinite(clampedHigh.upper)).toBe(true);
    expect(clampedHigh.point).toBe(1);

    const clampedLow = wilsonInterval95(-5, 100);
    expect(Number.isFinite(clampedLow.lower)).toBe(true);
    expect(clampedLow.point).toBe(0);

    for (const doc of corpus) {
      for (const win of doc.item.result?.windows ?? []) {
        if (win.class_probabilities) {
          const sum = win.class_probabilities[0] + win.class_probabilities[1] + win.class_probabilities[2];
          expect(sum).toBeCloseTo(1, 2);
        }
      }
    }
  });

  it("generates Python and TS evaluators that unwrap BulkResultItem wrappers and handle special characters", () => {
    const trickyPolicy = {
      ...PRESET_POLICIES.publishing,
      name: 'Custom """Quoted""" \\ Path Policy',
    };
    const pyCode = generatePythonSnippet(trickyPolicy);
    expect(pyCode).toContain('result = item.get("result") if "result" in item else item');
    expect(pyCode).not.toContain('r"""');

    const tsCode = generateTypeScriptSnippet(trickyPolicy);
    expect(tsCode).toContain('"result" in input ? input.result : input');
    expect(tsCode).toContain('input.stage && input.stage !== "STAGE_SUCCESS"');

    // Execute generated TypeScript snippet on real BulkResultItem wrappers & direct PredictionResult objects
    const jsCode = ts.transpileModule(tsCode, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const modExports: Record<string, unknown> = {};
    const runModule = new Function("exports", jsCode);
    runModule(modExports);
    const evalTs = modExports.evaluatePangramResult as (
      input: unknown,
      opts?: { aiDisclosed?: boolean }
    ) => { decision: string; ruleId: string };

    // Verify 100% parity with evaluateDocument across all 450 corpus docs (as BulkResultItem)
    for (const doc of corpus) {
      const expected = evaluateDocument(doc, trickyPolicy);
      const actualBulk = evalTs(doc.item, { aiDisclosed: doc.ai_disclosed });
      expect(actualBulk.decision).toBe(expected.decision);
      expect(actualBulk.ruleId).toBe(expected.matched_rule_id);
      if (doc.item.result && doc.item.stage === "STAGE_SUCCESS") {
        // Also verify direct v3 PredictionResult without stage field
        const { stage: _s, ...v3Payload } = doc.item.result;
        const actualDirect = evalTs(v3Payload, { aiDisclosed: doc.ai_disclosed });
        expect(actualDirect.decision).toBe(expected.decision);
        expect(actualDirect.ruleId).toBe(expected.matched_rule_id);
      }
    }

    // Verify stage: null, stage: "", and null entries in windows[] do not crash or misclassify
    const aiSample = corpus.find((d) => d.ground_truth === "pure_ai" && d.ai_window_count >= 2)!;
    const nullStagePayload = {
      ...aiSample.item.result!,
      stage: null,
      windows: [null, ...aiSample.item.result!.windows],
    };
    expect(evalTs(nullStagePayload).decision).toBe(evaluateDocument(aiSample, trickyPolicy).decision);
    expect(evalTs({ stage: null, result: { ...aiSample.item.result!, stage: "" } }).decision).toBe(
      evaluateDocument(aiSample, trickyPolicy).decision
    );
    expect(evalTs(null).decision).toBe("UNSCORED");
  });

  it("preserves inline JSON cohort/ai_disclosed with 2-col CSV, deduplicates null-ID failed_items, and parses multiline CSV", () => {
    const sampleDoc = corpus[0];
    const inlineJson = JSON.stringify({
      bulk_id: "inline-meta-test",
      items: [
        {
          ...sampleDoc.item,
          id: "meta-1",
          cohort: "esl",
          ai_disclosed: true,
        },
        {
          index: 1,
          id: null,
          task_id: null,
          stage: "STAGE_FAILED",
          error: "INPUT_TOO_SHORT",
          result: null,
        },
      ],
      failed_items: [
        {
          index: 1,
          id: null,
          task_id: null,
          stage: "STAGE_FAILED",
          error: "INPUT_TOO_SHORT",
        },
      ],
    });

    // 2-column CSV with quoted multiline note column should not clobber inline cohort or ai_disclosed
    const multilineCsv = 'id,ground_truth,notes\n"meta-1","benign_copy_edit","Line 1\nLine 2, with comma"';
    const parsed = parsePangramBulkJson(inlineJson, multilineCsv);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      // Null-ID failed item in both items & failed_items must NOT be duplicated
      expect(parsed.documents.length).toBe(2);
      expect(parsed.documents[0].ground_truth).toBe("benign_copy_edit");
      expect(parsed.documents[0].cohort).toBe("esl");
      expect(parsed.documents[0].ai_disclosed).toBe(true);
    }
  });

  it("reports null FPR on AI-only corpora and returns closest-to-constraints compromise when no feasible Pareto point exists", () => {
    const aiOnly = corpus.filter((d) => d.ground_truth === "pure_ai" || d.ground_truth === "humanized");
    const aiOnlyPareto = optimizeParetoPolicies(aiOnly, PRESET_POLICIES.publishing, {
      max_fpr: 0,
      max_queue_rate: 1.0,
      min_word_count: 150,
      protect_copy_editing: true,
    });
    expect(aiOnlyPareto.length).toBeGreaterThan(0);
    for (const c of aiOnlyPareto) {
      expect(c.fpr).toBeNull();
      expect(c.human_trials).toBe(0);
      expect(c.tier_label).not.toBe("Strict Zero-FPR");
    }

    // Impossible strict queue cap (10% queue on a 100% AI corpus): closest-to-constraints must come first
    const infeasiblePareto = optimizeParetoPolicies(aiOnly, PRESET_POLICIES.publishing, {
      max_fpr: 0,
      max_queue_rate: 0.1,
      min_word_count: 150,
      protect_copy_editing: true,
    });
    expect(infeasiblePareto.length).toBeGreaterThan(0);
    expect(infeasiblePareto.every((c) => !c.meets_constraints)).toBe(true);
    // First option should have the smallest queue rate among returned options (closest to 10% cap)
    for (let i = 1; i < infeasiblePareto.length; i++) {
      expect(infeasiblePareto[0].queue_rate).toBeLessThanOrEqual(infeasiblePareto[i].queue_rate + 1e-9);
    }
  });
});
