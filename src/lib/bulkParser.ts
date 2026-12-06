import { billableUnitsForWords, countWords } from "./stats";
import type {
  BulkResultItem,
  BulkResultsPage,
  CorpusDocument,
  GroundTruthLabel,
  PredictionResult,
  PredictionWindow,
} from "./types";

const VALID_TRUTH = new Set<GroundTruthLabel>([
  "human",
  "benign_copy_edit",
  "pure_ai",
  "humanized",
  "unlabeled",
]);

function normalizeTruth(raw: string | undefined): GroundTruthLabel {
  if (!raw) return "unlabeled";
  const v = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (v === "ai" || v === "ai_generated") return "pure_ai";
  if (v === "copy_edit" || v === "ai_assisted" || v === "assisted" || v === "edited") return "benign_copy_edit";
  if (v === "humanizer" || v === "paraphrased" || v === "bypass") return "humanized";
  if (VALID_TRUTH.has(v as GroundTruthLabel)) return v as GroundTruthLabel;
  return "unlabeled";
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseWindow(raw: unknown): PredictionWindow | null {
  if (!isObject(raw)) return null;
  if (typeof raw.text !== "string") return null;
  const label =
    raw.label === "AI-Generated" || raw.label === "AI-Assisted" || raw.label === "Human Written"
      ? raw.label
      : "Human Written";
  const start = typeof raw.start_index === "number" && Number.isFinite(raw.start_index) ? raw.start_index : 0;
  const end = typeof raw.end_index === "number" && Number.isFinite(raw.end_index) ? raw.end_index : [...raw.text].length;
  const aiAssist =
    typeof raw.ai_assistance_score === "number" && Number.isFinite(raw.ai_assistance_score)
      ? raw.ai_assistance_score
      : 0;

  const win: PredictionWindow = {
    text: raw.text,
    label,
    ai_assistance_score: aiAssist,
    confidence: raw.confidence === "High" || raw.confidence === "Medium" || raw.confidence === "Low" ? raw.confidence : "Medium",
    start_index: start,
    end_index: end,
    word_count: typeof raw.word_count === "number" ? raw.word_count : countWords(raw.text),
    token_length: typeof raw.token_length === "number" ? raw.token_length : Math.round(countWords(raw.text) * 1.3),
  };

  if (typeof raw.is_humanized === "boolean") win.is_humanized = raw.is_humanized;
  if (typeof raw.humanizer_score === "number" && Number.isFinite(raw.humanizer_score)) {
    win.humanizer_score = raw.humanizer_score;
  }
  if (typeof raw.calibrated_confidence === "number" && Number.isFinite(raw.calibrated_confidence)) {
    win.calibrated_confidence = raw.calibrated_confidence;
  }
  if (
    Array.isArray(raw.class_probabilities) &&
    raw.class_probabilities.length === 3 &&
    raw.class_probabilities.every((n) => typeof n === "number" && Number.isFinite(n))
  ) {
    win.class_probabilities = raw.class_probabilities as [number, number, number];
  }
  return win;
}

function parsePredictionResult(raw: unknown): PredictionResult | null {
  if (!isObject(raw)) return null;
  if (typeof raw.text !== "string") return null;
  const windows = Array.isArray(raw.windows)
    ? raw.windows.map(parseWindow).filter((w): w is PredictionWindow => w !== null)
    : [];

  return {
    stage: typeof raw.stage === "string" ? raw.stage : "STAGE_SUCCESS",
    version: typeof raw.version === "string" ? raw.version : "4.1",
    text: raw.text,
    headline: typeof raw.headline === "string" ? raw.headline : "Scored Document",
    prediction: typeof raw.prediction === "string" ? raw.prediction : "",
    prediction_short:
      raw.prediction_short === "AI" || raw.prediction_short === "Human" || raw.prediction_short === "Mixed"
        ? raw.prediction_short
        : "Human",
    fraction_ai: typeof raw.fraction_ai === "number" && Number.isFinite(raw.fraction_ai) ? raw.fraction_ai : 0,
    fraction_ai_assisted:
      typeof raw.fraction_ai_assisted === "number" && Number.isFinite(raw.fraction_ai_assisted)
        ? raw.fraction_ai_assisted
        : 0,
    fraction_human:
      typeof raw.fraction_human === "number" && Number.isFinite(raw.fraction_human) ? raw.fraction_human : 0,
    num_ai_segments:
      typeof raw.num_ai_segments === "number"
        ? raw.num_ai_segments
        : windows.filter((w) => w.label === "AI-Generated").length,
    num_ai_assisted_segments:
      typeof raw.num_ai_assisted_segments === "number"
        ? raw.num_ai_assisted_segments
        : windows.filter((w) => w.label === "AI-Assisted").length,
    num_human_segments:
      typeof raw.num_human_segments === "number"
        ? raw.num_human_segments
        : windows.filter((w) => w.label === "Human Written").length,
    windows,
  };
}

export function hydrateDocument(
  item: BulkResultItem,
  meta?: { title?: string; ground_truth?: GroundTruthLabel; cohort?: "native" | "esl" | "general"; ai_disclosed?: boolean }
): CorpusDocument {
  const result = item.result;
  const wordCount = result ? countWords(result.text) : 0;
  const windows = result?.windows ?? [];
  const maxHumanizer = windows.reduce((m, w) => Math.max(m, w.humanizer_score ?? 0), 0);
  const anyHumanized = windows.some((w) => Boolean(w.is_humanized));
  const aiWindowCount = windows.filter((w) => w.label === "AI-Generated").length;
  const docId = item.id ?? `item-${item.index + 1}`;
  const snippet = result?.text
    ? result.text.trim().slice(0, 56).replace(/\s+/g, " ") + (result.text.length > 56 ? "…" : "")
    : item.error || "Unscored bulk item";

  return {
    id: docId,
    title: meta?.title || snippet,
    cohort: meta?.cohort ?? "general",
    ai_disclosed: meta?.ai_disclosed ?? false,
    ground_truth: meta?.ground_truth ?? "unlabeled",
    item,
    word_count: wordCount,
    billable_units_p4:
      result && item.stage === "STAGE_SUCCESS" && (!result.stage || result.stage === "STAGE_SUCCESS")
        ? billableUnitsForWords(wordCount, "pangram-4")
        : 0,
    max_humanizer_score: maxHumanizer,
    any_humanized: anyHumanized,
    ai_window_count: aiWindowCount,
  };
}

export interface GroundTruthMapEntry {
  ground_truth: GroundTruthLabel;
  cohort?: "native" | "esl" | "general";
  ai_disclosed?: boolean;
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * RFC-4180 CSV document parser supporting quoted fields, embedded commas/newlines, and escaped quotes ("").
 */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldStarted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (!fieldStarted && (ch === " " || ch === "\t")) {
      continue;
    }

    if (!fieldStarted && ch === '"') {
      inQuotes = true;
      fieldStarted = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
      fieldStarted = false;
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i += 1;
      }
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = "";
      fieldStarted = false;
    } else {
      field += ch;
      fieldStarted = true;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }
  return rows;
}

/**
 * Parses an optional CSV mapping `id,ground_truth[,cohort,ai_disclosed]`.
 */
export function parseGroundTruthCsv(csvText: string): Map<string, GroundTruthMapEntry> {
  const map = new Map<string, GroundTruthMapEntry>();
  const rows = parseCsvRows(stripBom(csvText));
  if (rows.length < 2) return map;

  const headers = rows[0].map((h) => h.toLowerCase());
  const idIdx = headers.findIndex((h) => h === "id" || h === "doc_id" || h === "item_id");
  const gtIdx = headers.findIndex((h) => h === "ground_truth" || h === "expected_label" || h === "label");
  const cohortIdx = headers.findIndex((h) => h === "cohort");
  const discIdx = headers.findIndex((h) => h === "ai_disclosed");
  if (idIdx < 0 || gtIdx < 0) return map;

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    const id = cols[idIdx];
    if (!id) continue;

    const entry: GroundTruthMapEntry = {
      ground_truth: normalizeTruth(cols[gtIdx]),
    };

    if (cohortIdx >= 0) {
      const rawCohort = cols[cohortIdx]?.toLowerCase() ?? "";
      if (rawCohort === "esl" || rawCohort === "native" || rawCohort === "general") {
        entry.cohort = rawCohort;
      }
    }

    if (discIdx >= 0) {
      const rawDisc = cols[discIdx]?.toLowerCase() ?? "";
      if (rawDisc === "true" || rawDisc === "1" || rawDisc === "yes") {
        entry.ai_disclosed = true;
      } else if (rawDisc === "false" || rawDisc === "0" || rawDisc === "no") {
        entry.ai_disclosed = false;
      }
    }

    map.set(id, entry);
  }
  return map;
}

export interface BulkParseOutcome {
  ok: true;
  bulkId: string;
  documents: CorpusDocument[];
  csvWarning?: string;
}

export interface BulkParseFailure {
  ok: false;
  error: string;
}

/**
 * Strictly parses a Pangram `GET /bulk/{id}/results` payload (BulkResultsPage, BulkResultItem[],
 * or direct PredictionResult records) into hydrated CorpusDocuments. Never silently swallows malformed payloads.
 */
export function parsePangramBulkJson(
  jsonText: string,
  truthCsvText?: string
): BulkParseOutcome | BulkParseFailure {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripBom(jsonText));
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON syntax: ${err instanceof Error ? err.message : "could not parse file"}.`,
    };
  }

  let rawItems: unknown[] = [];
  let rawFailed: unknown[] = [];
  let bulkId = "imported-bulk";

  if (Array.isArray(parsed)) {
    rawItems = parsed;
  } else if (isObject(parsed) && Array.isArray(parsed.items)) {
    rawItems = parsed.items;
    if (typeof parsed.bulk_id === "string" && parsed.bulk_id.trim()) {
      bulkId = parsed.bulk_id.trim();
    }
    if (Array.isArray(parsed.failed_items)) {
      rawFailed = parsed.failed_items;
    }
  } else if (isObject(parsed) && typeof parsed.text === "string" && typeof parsed.fraction_ai === "number") {
    rawItems = [parsed];
    bulkId = "single-result";
  } else {
    return {
      ok: false,
      error:
        'Expected a Pangram BulkResultsPage object (`{ "bulk_id": "...", "items": [...] }`) or an array of BulkResultItem records.',
    };
  }

  const trimmedCsv = truthCsvText?.trim() ?? "";
  const truthMap = trimmedCsv ? parseGroundTruthCsv(trimmedCsv) : new Map<string, GroundTruthMapEntry>();
  const docs: CorpusDocument[] = [];
  const seenIds = new Set<string>();
  const seenItemIndices = new Set<number>();
  let matchedCsvCount = 0;

  const allocUniqueId = (baseId: string): string => {
    if (!seenIds.has(baseId)) {
      seenIds.add(baseId);
      return baseId;
    }
    let suffix = 2;
    while (seenIds.has(`${baseId}#${suffix}`)) {
      suffix += 1;
    }
    const unique = `${baseId}#${suffix}`;
    seenIds.add(unique);
    return unique;
  };

  for (let i = 0; i < rawItems.length; i++) {
    const entry = rawItems[i];
    if (!isObject(entry)) continue;
    const idx = typeof entry.index === "number" ? entry.index : i;
    seenItemIndices.add(idx);
    const rawId = typeof entry.id === "string" && entry.id.trim() ? entry.id.trim() : `doc-${idx + 1}`;
    const id = allocUniqueId(rawId);

    const hasDirectPrediction =
      entry.result === undefined &&
      typeof entry.text === "string" &&
      typeof entry.fraction_ai === "number";

    const result = entry.result
      ? parsePredictionResult(entry.result)
      : hasDirectPrediction
        ? parsePredictionResult(entry)
        : null;

    let stage =
      typeof entry.stage === "string" ? entry.stage : result ? result.stage : "STAGE_FAILED";
    if (result && result.stage && result.stage !== "STAGE_SUCCESS") {
      stage = result.stage;
    }
    const error = typeof entry.error === "string" ? entry.error : null;

    const item: BulkResultItem = {
      index: idx,
      id,
      task_id: typeof entry.task_id === "string" ? entry.task_id : null,
      stage,
      error,
      result,
    };

    const inlineTruth = typeof entry.ground_truth === "string" ? normalizeTruth(entry.ground_truth) : undefined;
    const inlineCohort =
      entry.cohort === "esl" || entry.cohort === "native" ? entry.cohort : "general";
    const inlineDisclosed = typeof entry.ai_disclosed === "boolean" ? entry.ai_disclosed : false;

    const csvMeta = truthMap.get(id) ?? truthMap.get(rawId);
    if (csvMeta) matchedCsvCount += 1;
    const groundTruth = csvMeta?.ground_truth ?? inlineTruth ?? "unlabeled";
    const title = typeof entry.title === "string" ? entry.title : undefined;

    docs.push(
      hydrateDocument(item, {
        title,
        ground_truth: groundTruth,
        cohort: csvMeta?.cohort ?? inlineCohort,
        ai_disclosed: csvMeta?.ai_disclosed ?? inlineDisclosed,
      })
    );
  }

  for (let i = 0; i < rawFailed.length; i++) {
    const entry = rawFailed[i];
    if (!isObject(entry)) continue;
    const idx = typeof entry.index === "number" ? entry.index : rawItems.length + i;
    const hasExplicitId = typeof entry.id === "string" && entry.id.trim().length > 0;
    const rawId = hasExplicitId ? (entry.id as string).trim() : `failed-${idx + 1}`;
    // Skip failed_items entries that already appeared in `items` (matched by explicit ID or null-ID index)
    if (hasExplicitId && seenIds.has(rawId)) continue;
    if (!hasExplicitId && seenItemIndices.has(idx)) continue;
    const id = allocUniqueId(rawId);
    seenItemIndices.add(idx);
    const item: BulkResultItem = {
      index: idx,
      id,
      task_id: typeof entry.task_id === "string" ? entry.task_id : null,
      stage: typeof entry.stage === "string" ? entry.stage : "STAGE_FAILED",
      error: typeof entry.error === "string" ? entry.error : "Item failed during bulk processing",
      result: null,
    };
    const csvMeta = truthMap.get(id) ?? truthMap.get(rawId);
    if (csvMeta) matchedCsvCount += 1;
    docs.push(
      hydrateDocument(item, {
        ground_truth: csvMeta?.ground_truth ?? "unlabeled",
        cohort: csvMeta?.cohort ?? "general",
        ai_disclosed: csvMeta?.ai_disclosed ?? false,
      })
    );
  }

  if (docs.length === 0) {
    return {
      ok: false,
      error: "No valid BulkResultItem records found in the uploaded JSON.",
    };
  }

  let csvWarning: string | undefined;
  if (trimmedCsv) {
    if (truthMap.size === 0) {
      csvWarning = "Ground-truth CSV was skipped: expected a header row containing 'id' and 'ground_truth' columns.";
    } else if (matchedCsvCount === 0) {
      csvWarning = `Ground-truth CSV had ${truthMap.size} row${truthMap.size === 1 ? "" : "s"}, but none of its IDs matched the uploaded JSON.`;
    }
  }

  return { ok: true, bulkId, documents: docs, csvWarning };
}

/**
 * Generates a small, valid sample BulkResultsPage JSON string users can download or test-import.
 */
export function buildSampleBulkExportJson(docs: CorpusDocument[], limit = 12): string {
  const slice = docs.slice(0, limit);
  const payload: BulkResultsPage = {
    bulk_id: "bulk_pangram41_sample_01",
    offset: 0,
    limit: slice.length,
    total_items: slice.length,
    items: slice.map((d) => d.item),
    failed_items: slice
      .filter((d) => !d.item.result || d.item.stage !== "STAGE_SUCCESS")
      .map(({ item }) => ({
        index: item.index,
        id: item.id,
        task_id: item.task_id,
        stage: item.stage,
        error: item.error,
      })),
  };
  return JSON.stringify(payload, null, 2);
}
