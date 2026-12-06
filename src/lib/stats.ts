import type { CorpusDocument, CostBreakdown, PredictionWindow, WilsonInterval } from "./types";

const Z_95 = 1.959963984540054;

/**
 * Deterministic word count on normalized text matching Pangram's whitespace tokenization.
 */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Exact per-item ceiling billable units:
 * - Pangram 4 / 4.1: max(1, ceil(words / 100)) per item ($0.04 Bulk vs $0.05 Single)
 * - Pangram 3: max(1, ceil(words / 1000)) per item
 */
export function billableUnitsForWords(words: number, model: "pangram-4" | "pangram-3" = "pangram-4"): number {
  const divisor = model === "pangram-4" ? 100 : 1000;
  return Math.max(1, Math.ceil(Math.max(0, words) / divisor));
}

export function computeCostBreakdown(
  docs: CorpusDocument[],
  model: "pangram-4" | "pangram-3" = "pangram-4"
): CostBreakdown {
  let scoredDocs = 0;
  let totalWords = 0;
  let billableUnits = 0;

  for (const doc of docs) {
    const res = doc.item.result;
    if (res && doc.item.stage === "STAGE_SUCCESS" && (!res.stage || res.stage === "STAGE_SUCCESS")) {
      scoredDocs += 1;
      totalWords += doc.word_count;
      billableUnits += billableUnitsForWords(doc.word_count, model);
    }
  }

  const bulkUnitRate = 0.04;
  const singleUnitRate = 0.05;
  const bulkCost = Number((billableUnits * bulkUnitRate).toFixed(2));
  const singleCost = Number((billableUnits * singleUnitRate).toFixed(2));

  return {
    model,
    scored_docs: scoredDocs,
    total_words: totalWords,
    billable_units: billableUnits,
    bulk_cost_usd: bulkCost,
    single_cost_usd: singleCost,
    savings_usd: Number((singleCost - bulkCost).toFixed(2)),
  };
}

/**
 * 95% Wilson Score Confidence Interval for binomial proportions (FPR on known-human docs).
 * Accurate even when observed false positives = 0 (e.g., 0/220 -> upper bound 1.71%).
 */
export function wilsonInterval95(successes: number, trials: number): WilsonInterval {
  if (trials <= 0) {
    return { point: 0, lower: 0, upper: 1, successes: 0, trials: 0 };
  }
  const safeSuccesses = Math.max(0, Math.min(trials, successes));
  const p = safeSuccesses / trials;
  const z2 = Z_95 * Z_95;
  const denom = 1 + z2 / trials;
  const center = (p + z2 / (2 * trials)) / denom;
  const margin = (Z_95 * Math.sqrt((p * (1 - p)) / trials + z2 / (4 * trials * trials))) / denom;

  return {
    point: p,
    lower: Math.max(0, center - margin),
    upper: Math.min(1, center + margin),
    successes: safeSuccesses,
    trials,
  };
}

export interface HighlightSegment {
  text: string;
  window: PredictionWindow | null;
  start: number;
  end: number;
}

/**
 * Python `start_index` / `end_index` index Unicode code points on normalized `result.text`.
 * JS `.slice()` uses UTF-16 code units and corrupts offsets after emoji/non-BMP characters.
 * This slices safely via `[...text]` code points.
 */
export function sliceByCodePoints(text: string, start: number, end: number): string {
  const cps = [...text];
  const safeStart = Math.max(0, Math.min(start, cps.length));
  const safeEnd = Math.max(safeStart, Math.min(end, cps.length));
  return cps.slice(safeStart, safeEnd).join("");
}

/**
 * Builds ordered, non-overlapping highlight segments over normalized `result.text`
 * using Unicode code-point offsets.
 */
export function buildHighlightSegments(text: string, windows: PredictionWindow[]): HighlightSegment[] {
  const cps = [...text];
  if (cps.length === 0) return [];
  if (!windows.length) {
    return [{ text, window: null, start: 0, end: cps.length }];
  }

  const sorted = [...windows]
    .filter((w) => Number.isFinite(w.start_index) && Number.isFinite(w.end_index) && w.end_index > w.start_index)
    .sort((a, b) => a.start_index - b.start_index);

  const segments: HighlightSegment[] = [];
  let cursor = 0;

  for (const win of sorted) {
    const start = Math.max(cursor, Math.min(win.start_index, cps.length));
    const end = Math.max(start, Math.min(win.end_index, cps.length));
    if (start > cursor) {
      segments.push({
        text: cps.slice(cursor, start).join(""),
        window: null,
        start: cursor,
        end: start,
      });
    }
    if (end > start) {
      segments.push({
        text: cps.slice(start, end).join(""),
        window: win,
        start,
        end,
      });
      cursor = end;
    }
  }

  if (cursor < cps.length) {
    segments.push({
      text: cps.slice(cursor).join(""),
      window: null,
      start: cursor,
      end: cps.length,
    });
  }

  return segments;
}

export function formatPct(value: number | null, digits = 1): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}
