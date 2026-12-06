import { hydrateDocument } from "./bulkParser";
import { countWords } from "./stats";
import type {
  BulkResultItem,
  CorpusDocument,
  GroundTruthLabel,
  PredictionResult,
  PredictionWindow,
  WindowLabel,
} from "./types";

/**
 * Deterministic PRNG (Mulberry32) so the N=450 calibration fixture is 100% reproducible
 * across browsers, tests, and screenshots.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ParagraphSpec {
  text: string;
  label: WindowLabel;
  aiScore: number;
  isHumanized: boolean;
  humanizerScore: number;
  confidence: "High" | "Medium" | "Low";
}

function buildResultFromParagraphs(
  paragraphs: ParagraphSpec[],
  fractionAi: number,
  fractionAssist: number
): PredictionResult {
  const fullText = paragraphs.map((p) => p.text).join("\n\n");
  const windows: PredictionWindow[] = [];
  let cpCursor = 0;

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    const cpLen = [...p.text].length;
    const start = cpCursor;
    const end = start + cpLen;
    const words = countWords(p.text);

    const rawAi = p.label === "AI-Generated" ? Math.max(0.72, Math.min(0.98, p.aiScore)) : p.label === "AI-Assisted" ? 0.14 : 0.008;
    const rawAssist = p.label === "AI-Assisted" ? Math.max(0.6, Math.min(0.84, p.aiScore)) : p.label === "AI-Generated" ? Math.min(0.12, Math.max(0.01, 1 - rawAi - 0.005)) : 0.022;
    const pAi = Number(rawAi.toFixed(4));
    const pAssist = Number(rawAssist.toFixed(4));
    const pHuman = Math.max(0, Number((1 - pAi - pAssist).toFixed(4)));
    const calibrated =
      p.confidence === "High" ? 0.992 : p.confidence === "Medium" ? 0.935 : 0.812;

    windows.push({
      text: p.text,
      label: p.label,
      ai_assistance_score: Number(p.aiScore.toFixed(3)),
      confidence: p.confidence,
      start_index: start,
      end_index: end,
      word_count: words,
      token_length: Math.round(words * 1.32),
      is_humanized: p.isHumanized,
      humanizer_score: Number(p.humanizerScore.toFixed(3)),
      calibrated_confidence: calibrated,
      class_probabilities: [pHuman, pAssist, pAi],
    });

    cpCursor = end + 2; // "\n\n" = 2 Unicode code points
  }

  const fAi = Number(Math.max(0, Math.min(1, fractionAi)).toFixed(3));
  const fAssist = Number(Math.max(0, Math.min(1 - fAi, fractionAssist)).toFixed(3));
  const fHuman = Number(Math.max(0, 1 - fAi - fAssist).toFixed(3));

  const numAi = windows.filter((w) => w.label === "AI-Generated").length;
  const numAssist = windows.filter((w) => w.label === "AI-Assisted").length;
  const numHuman = windows.filter((w) => w.label === "Human Written").length;

  let shortPred: "AI" | "Human" | "Mixed" = "Human";
  let headline = "Fully Human Written";
  let prediction = "We are highly confident this text is human-written.";

  if (fAi >= 0.7) {
    shortPred = "AI";
    headline = "Fully AI-Generated";
    prediction = "We are highly confident this text is AI-generated.";
  } else if (fAi >= 0.25 || fAssist >= 0.45) {
    shortPred = "Mixed";
    headline = fAi >= 0.25 ? "Mixed Human & AI-Generated" : "AI-Assisted Human Writing";
    prediction = "This document contains segments with elevated AI or assisted writing signals.";
  }

  return {
    stage: "STAGE_SUCCESS",
    version: "4.1",
    text: fullText,
    headline,
    prediction,
    prediction_short: shortPred,
    fraction_ai: fAi,
    fraction_ai_assisted: fAssist,
    fraction_human: fHuman,
    num_ai_segments: numAi,
    num_ai_assisted_segments: numAssist,
    num_human_segments: numHuman,
    windows,
  };
}

const HUMAN_PARAS = [
  "When we migrated our billing ledger off a single Postgres primary last winter, the hardest production bug had nothing to do with SQL locks or connection pool saturation. Our retry worker kept re-posting webhook callbacks whenever an upstream bank API timed out at 29 seconds, which meant customers briefly saw duplicate pending charges until we added deterministic idempotency keys keyed by invoice and settlement window.",
  "During Q3 field interviews with 18 municipal transit planners across Brooklyn and Queens, every single scheduler mentioned the exact same operational bottleneck: bus bunching spikes right after school dismissal even when scheduled headway tables look completely balanced on paper. We ended up instrumenting live AVL telemetry feeds with a 90-second rolling median instead of five-minute bucketed averages.",
  "I originally applied to this systems engineering role because I spent three years debugging tail latency on an ingestion queue that processed 40k events per second during market open. Nearly half our p99 regressions traced back to unbounded JSON deserialization and garbage-collection pauses inside a shared Envoy sidecar rather than the underlying database cluster itself.",
  "Our lab's longitudinal field study of coastal salt marshes in New Jersey relied on hand-logged salinity probes after hurricane storm surge knocked out two cellular telemetry stations in late October. Comparing manual boat transects against multispectral satellite reflectance revealed a six-week lag in cordgrass recovery that automated vegetation indices completely missed during the first winter.",
  "Writing blameless, genuinely useful postmortems took our platform team two full quarters to normalize. Early drafts read like defensive minute-by-minute chat timelines until we required every incident write-up to open with concrete customer impact, exact detection lag, and one structural architecture change that eliminates the entire class of failure rather than adding another noisy page alert.",
];

const ESL_HUMAN_PARAS = [
  "In my previous backend engineering position in Bengaluru, I was directly responsible for maintaining the high-volume payment reconciliation service for small merchant accounts across three partner banks. Because network latency between regional data centers was frequently unstable during festival peak traffic windows, we designed an explicit dead-letter queue paired with deterministic manual replay verification.",
  "Although English is my second language, I always write my architectural design proposals carefully by myself and review every technical tradeoff with teammates before implementation starts. In our recent cache invalidation redesign, reducing stale reads from four percent down to zero point two percent required strict monotonic version stamps attached to every replicated record.",
  "During my master's thesis research on distributed consensus protocols, I implemented a simplified Raft cluster in Go from scratch and measured leader election recovery times under asymmetric packet loss. The experimental trace logs demonstrated that randomized election timers alone were insufficient whenever local disk fsync jitter exceeded three hundred milliseconds under heavy write contention.",
];

const ASSISTED_PARAS = [
  "By streamlining cross-functional communication across backend, product, and reliability leads and standardizing our quarterly planning cadence, our engineering organization improved delivery predictability while maintaining high code quality across customer-facing workflows. After drafting my initial engineering notes from our Q2 launch logs, I used a grammar assistant strictly to tighten phrasing and clarify the milestone timeline metrics.",
  "This manuscript evaluates the structural resilience of urban community microgrids under prolonged summer heatwave demand spikes across four coastal substations. Language clarity, transition phrasing, and passive-voice sentences in the introduction were refined with standard copy-editing software while all empirical sensor measurements, statistical regression scripts, and analytical conclusions remain exclusively author-generated from primary field logs.",
  "My core motivation for joining an early-stage infrastructure startup is the tight feedback loop between pragmatic systems engineering decisions and measurable customer outcomes in production. I enjoy owning ambiguous technical scopes end-to-end, from initial relational data modeling and API contract design through latency observability, incident playbooks, and reliable multi-region production rollout.",
];

const PURE_AI_PARAS = [
  "In today's rapidly evolving technological landscape, leveraging scalable, resilient architectures is paramount for driving sustainable organizational growth across global enterprise markets. By fostering seamless synergy across multidisciplinary engineering and product stakeholders, I consistently spearhead high-impact platform initiatives that unlock transformative operational value, accelerate cross-team velocity, and elevate software delivery excellence across the entire development lifecycle from initial inception through global production rollout.",
  "Furthermore, implementing robust observability frameworks, automated anomaly detection pipelines, and proactive incident management strategies empowers modern distributed engineering organizations to mitigate systemic latency bottlenecks well before they adversely impact end-user satisfaction or revenue continuity. Through continuous telemetry iteration, disciplined post-incident review, and data-driven roadmap prioritization, high-performing teams cultivate an enduring culture of relentless innovation and measurable system reliability.",
  "Ultimately, the convergence of generative artificial intelligence, cloud-native orchestration, and human strategic creativity presents an unprecedented opportunity to fundamentally redefine traditional industry paradigms and unlock new competitive frontiers. By embracing forward-thinking engineering methodologies, investing in modular platform foundations, and maintaining an unwavering commitment to customer-centric craftsmanship, forward-looking organizations can navigate complex market dynamics with remarkable agility and precision.",
];

const HUMANIZED_PARAS = [
  "Look, everyone keeps talking about building scalable software systems nowadays, right? Honestly, when you actually get down to the day-to-day work, getting product and engineering squads on the same page really does push company growth forward in a huge way. I've spent plenty of years kicking off messy platform projects that end up boosting how smoothly releases ship from early planning all the way to live customer traffic.",
  "On top of that, setting up solid monitoring dashboards, automated alerting checks, and staying ahead of late-night outages lets busy dev teams catch tricky latency slowdowns way before regular users notice anything broke. If you keep tweaking your workflows and let actual production numbers guide what you prioritize next, the whole group just gets dramatically better at shipping dependable code week after week.",
  "At the end of the day, mixing smart AI automation with real human product judgment is a pretty wild chance to shake up how older enterprise industries operate. Teams that stay open to fresh ways of structuring their stack and keep their engineering bar super high usually figure out how to dodge gnarly scaling roadblocks without ever losing their delivery momentum.",
];

const TITLES_BY_TRUTH: Record<GroundTruthLabel, string[]> = {
  human: [
    "Staff Backend Application — Billing Ledger Migration",
    "Transit Headway Field Study — Queens Corridor",
    "Systems Engineer Cover Note — Ingestion Tail Latency",
    "NJ Salt Marsh Salinity Transect Report",
    "Q4 Incident Postmortem Process Memo",
    "Distributed Consensus Thesis — Raft Fsync Analysis",
    "Merchant Reconciliation Queue Proposal (ESL)",
    "Monotonic Cache Invalidation RFC (ESL)",
  ],
  benign_copy_edit: [
    "Microgrid Heatwave Resilience Manuscript (Copy-Edited)",
    "Engineering Planning Cadence Summary (Grammarly Polished)",
    "Principal SWE Application Essay (Lightly Copy-Edited)",
    "Peer Review Commentary — Clarity Pass Only",
  ],
  pure_ai: [
    "SWE Application — 'Rapidly Evolving Landscape' Essay",
    "Guest Editorial Submission — Unattributed LLM Draft",
    "Take-Home Architecture Writeup — Synthetic Prose",
    "Research Literature Review — Fully Generated Sections",
  ],
  humanized: [
    "Senior Eng Cover Letter — Paraphrased / Humanized",
    "Journal Abstract — StealthGPT-Rewritten Submission",
    "Applicant Essay — Conversational Humanizer Pass",
    "Student Term Paper — Post-Processed Bypass Attempt",
  ],
  unlabeled: ["Unlabeled Bulk Submission"],
};

/**
 * Generates an N=450 schema-exact Pangram 4.1 calibration corpus:
 * - 306 Known-Human scored docs (210 native + 96 ESL) — calibrated to Pangram 4's near-zero FPR
 *   with 4 realistic high-overlap borderline human docs and 2 short notes so threshold tradeoffs are visible
 * - 40 Benign AI Copy-Edit docs (moderate fraction_ai_assisted, low fraction_ai)
 * - 50 Pure-AI docs (high fraction_ai, 2-3 AI windows)
 * - 50 Humanized AI evasion docs (mixed fraction_ai, elevated windows[].humanizer_score)
 * - 4 Partial / Failed Bulk items (<50 words or upstream error) to verify explicit Unscored accounting
 * Total = 450 docs.
 */
export function buildCalibrationCorpus(): CorpusDocument[] {
  const rand = mulberry32(20261206);
  const docs: CorpusDocument[] = [];
  let idx = 0;

  const pushDoc = (
    truth: GroundTruthLabel,
    cohort: "native" | "esl" | "general",
    aiDisclosed: boolean,
    result: PredictionResult | null,
    error: string | null = null,
    customTitle?: string
  ) => {
    const id = `pilot-${String(idx + 1).padStart(3, "0")}`;
    const titles = TITLES_BY_TRUTH[truth];
    const title = customTitle ?? `${titles[idx % titles.length]} #${idx + 1}`;
    const item: BulkResultItem = {
      index: idx,
      id,
      task_id: result ? `tsk_${(idx + 1001).toString(36)}` : null,
      stage: result ? "STAGE_SUCCESS" : "STAGE_FAILED",
      error,
      result,
    };
    docs.push(hydrateDocument(item, { title, ground_truth: truth, cohort, ai_disclosed: aiDisclosed }));
    idx += 1;
  };

  // 1) 306 Known-Human docs (210 native + 96 ESL) -> n >= 300 for tight 95% Wilson CI (<1.24%)
  for (let i = 0; i < 306; i++) {
    const isEsl = i >= 210;
    const pool = isEsl ? ESL_HUMAN_PARAS : HUMAN_PARAS;
    const p1Base = pool[i % pool.length];
    const p2Base = pool[(i + 1) % pool.length];
    // Include an explicit non-BMP emoji prefix on doc #1 to prove Unicode code-point offset alignment!
    const p1 =
      i === 0
        ? `🚀 Launch retrospective: ${p1Base}`
        : i % 11 === 0
          ? `Note (${i + 1}): ${p1Base}`
          : p1Base;

    // 4 realistic borderline human docs so aggressive thresholds visibly induce real False Positives!
    const isBorderline = i === 18 || i === 89 || i === 232 || i === 278;
    const isShortHuman = i === 44 || i === 117; // <120 words (triggers min_word_count guardrail!)

    if (isShortHuman) {
      const result = buildResultFromParagraphs(
        [
          {
            text: p1,
            label: "AI-Assisted",
            aiScore: 0.44,
            isHumanized: false,
            humanizerScore: 0.12,
            confidence: "Low",
          },
        ],
        0.38,
        0.24
      );
      pushDoc("human", isEsl ? "esl" : "native", false, result, null, `Short Candidate Note (${isEsl ? "ESL" : "Native"}) #${i + 1}`);
      continue;
    }

    if (isBorderline) {
      const fAi = i === 18 ? 0.34 : i === 89 ? 0.28 : i === 232 ? 0.44 : 0.22;
      const humScore = i === 232 ? 0.56 : 0.46;
      const result = buildResultFromParagraphs(
        [
          {
            text: p1,
            label: "Human Written",
            aiScore: 0.08,
            isHumanized: false,
            humanizerScore: 0.06,
            confidence: "High",
          },
          {
            text: p2Base,
            label: fAi >= 0.34 ? "AI-Generated" : "AI-Assisted",
            aiScore: fAi >= 0.34 ? 0.68 : 0.54,
            isHumanized: i === 232,
            humanizerScore: humScore,
            confidence: "Low",
          },
          {
            text: HUMAN_PARAS[(i + 2) % HUMAN_PARAS.length],
            label: "Human Written",
            aiScore: 0.05,
            isHumanized: false,
            humanizerScore: 0.05,
            confidence: "High",
          },
        ],
        fAi,
        0.18
      );
      pushDoc("human", isEsl ? "esl" : "native", false, result);
      continue;
    }

    const noiseAi = rand() * 0.06;
    const noiseAssist = rand() * (isEsl ? 0.16 : 0.1);
    const noiseHum = rand() * 0.14;
    const result = buildResultFromParagraphs(
      [
        {
          text: p1,
          label: "Human Written",
          aiScore: 0.02 + rand() * 0.06,
          isHumanized: false,
          humanizerScore: noiseHum * 0.6,
          confidence: "High",
        },
        {
          text: p2Base,
          label: "Human Written",
          aiScore: 0.02 + rand() * 0.08,
          isHumanized: false,
          humanizerScore: noiseHum,
          confidence: "High",
        },
        {
          text: HUMAN_PARAS[(i + 2) % HUMAN_PARAS.length],
          label: "Human Written",
          aiScore: 0.01 + rand() * 0.05,
          isHumanized: false,
          humanizerScore: noiseHum * 0.5,
          confidence: "High",
        },
      ],
      noiseAi,
      noiseAssist
    );
    pushDoc("human", isEsl ? "esl" : "native", false, result);
  }

  // 2) 40 Benign Copy-Edit docs (Grammarly / light AI language polish)
  for (let i = 0; i < 40; i++) {
    const disclosed = i % 2 === 0;
    const fAssist = 0.38 + rand() * 0.44; // 0.38..0.82
    const fAi = 0.03 + rand() * 0.15; // 0.03..0.18
    const humScore = 0.08 + rand() * 0.24;
    const result = buildResultFromParagraphs(
      [
        {
          text: HUMAN_PARAS[i % HUMAN_PARAS.length],
          label: "Human Written",
          aiScore: 0.09,
          isHumanized: false,
          humanizerScore: 0.06,
          confidence: "High",
        },
        {
          text: ASSISTED_PARAS[i % ASSISTED_PARAS.length],
          label: "AI-Assisted",
          aiScore: 0.52 + rand() * 0.32,
          isHumanized: false,
          humanizerScore: humScore,
          confidence: "Medium",
        },
        {
          text: ASSISTED_PARAS[(i + 1) % ASSISTED_PARAS.length],
          label: "AI-Assisted",
          aiScore: 0.48 + rand() * 0.28,
          isHumanized: false,
          humanizerScore: humScore * 0.8,
          confidence: "Medium",
        },
      ],
      fAi,
      fAssist
    );
    pushDoc("benign_copy_edit", i % 3 === 0 ? "esl" : "native", disclosed, result);
  }

  // 3) 50 Pure-AI docs (strong fraction_ai; realistic tail from 0.26 to 0.99)
  for (let i = 0; i < 50; i++) {
    const fAi = i < 42 ? 0.62 + rand() * 0.37 : 0.26 + rand() * 0.34;
    const fAssist = Math.min(1 - fAi, 0.05 + rand() * 0.16);
    const twoAiWindows = fAi >= 0.45;
    const p1 = PURE_AI_PARAS[i % PURE_AI_PARAS.length];
    const p2 = PURE_AI_PARAS[(i + 1) % PURE_AI_PARAS.length];
    const p3 = twoAiWindows ? PURE_AI_PARAS[(i + 2) % PURE_AI_PARAS.length] : HUMAN_PARAS[i % HUMAN_PARAS.length];

    const result = buildResultFromParagraphs(
      [
        {
          text: p1,
          label: "AI-Generated",
          aiScore: 0.82 + rand() * 0.17,
          isHumanized: false,
          humanizerScore: 0.08 + rand() * 0.15,
          confidence: "High",
        },
        {
          text: p2,
          label: twoAiWindows ? "AI-Generated" : "AI-Assisted",
          aiScore: twoAiWindows ? 0.78 + rand() * 0.19 : 0.55 + rand() * 0.2,
          isHumanized: false,
          humanizerScore: 0.06 + rand() * 0.12,
          confidence: twoAiWindows ? "High" : "Medium",
        },
        {
          text: p3,
          label: twoAiWindows ? "AI-Generated" : "Human Written",
          aiScore: twoAiWindows ? 0.74 + rand() * 0.2 : 0.09,
          isHumanized: false,
          humanizerScore: 0.04,
          confidence: "High",
        },
      ],
      fAi,
      fAssist
    );
    pushDoc("pure_ai", "general", false, result);
  }

  // 4) 50 Humanized AI evasion docs (lower pure fraction_ai, elevated humanizer_score; ~14% subtle unseen tail)
  for (let i = 0; i < 50; i++) {
    const subtleUnseen = i >= 43; // reflects Max Spero's Dec 2026 note on unseen humanizer recall
    const humScore = subtleUnseen ? 0.34 + rand() * 0.18 : 0.54 + rand() * 0.42;
    const fAi = subtleUnseen ? 0.12 + rand() * 0.14 : 0.22 + rand() * 0.46;
    const fAssist = Math.min(1 - fAi, 0.2 + rand() * 0.28);

    const result = buildResultFromParagraphs(
      [
        {
          text: HUMANIZED_PARAS[i % HUMANIZED_PARAS.length],
          label: fAi >= 0.42 ? "AI-Generated" : "AI-Assisted",
          aiScore: 0.55 + rand() * 0.32,
          isHumanized: humScore >= 0.5,
          humanizerScore: humScore,
          confidence: humScore >= 0.72 ? "High" : "Medium",
        },
        {
          text: HUMANIZED_PARAS[(i + 1) % HUMANIZED_PARAS.length],
          label: fAi >= 0.52 ? "AI-Generated" : "AI-Assisted",
          aiScore: 0.5 + rand() * 0.3,
          isHumanized: humScore >= 0.55,
          humanizerScore: Math.max(0.18, humScore - 0.08),
          confidence: "Medium",
        },
        {
          text: HUMANIZED_PARAS[(i + 2) % HUMANIZED_PARAS.length],
          label: "Human Written",
          aiScore: 0.16,
          isHumanized: false,
          humanizerScore: 0.18,
          confidence: "Low",
        },
      ],
      fAi,
      fAssist
    );
    pushDoc("humanized", "general", false, result);
  }

  // 5) 4 Partial / Failed Bulk items (<50 words rejected by Pangram API -> explicit Unscored accounting)
  pushDoc(
    "human",
    "native",
    false,
    null,
    "INPUT_TOO_SHORT: Document contains 28 words (minimum 50 words required by Pangram Text API).",
    "Short Recruiter Referral Note (28 words — Unscored)"
  );
  pushDoc(
    "human",
    "esl",
    false,
    null,
    "INPUT_TOO_SHORT: Document contains 34 words (minimum 50 words required by Pangram Text API).",
    "Brief Cover Note (34 words — Unscored)"
  );
  pushDoc(
    "pure_ai",
    "general",
    false,
    null,
    "INPUT_TOO_SHORT: Document contains 41 words (minimum 50 words required by Pangram Text API).",
    "Short Synthetic Blurb (41 words — Unscored)"
  );
  pushDoc(
    "unlabeled",
    "general",
    false,
    null,
    "STAGE_FAILED: Empty normalized text body after HTML stripping.",
    "Malformed Blank Row (Unscored)"
  );

  return docs;
}
