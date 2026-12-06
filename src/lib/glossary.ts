export type GlossaryTermId =
  | "sample_batch"
  | "fpr"
  | "wilson_ci"
  | "humanizer"
  | "ai_assisted"
  | "pure_ai"
  | "bulk_api"
  | "zero_egress"
  | "window_span"
  | "policy_json"
  | "pareto"
  | "ll144"
  | "guardrail";

export interface GlossaryEntry {
  id: GlossaryTermId;
  term: string;
  aka?: string;
  short: string;
  plainEnglish: string;
  example: string;
}

export const GLOSSARY_ENTRIES: GlossaryEntry[] = [
  {
    id: "sample_batch",
    term: "How the Ready Sample Batch Was Created",
    aka: "Synthetic Pangram 4.1 Fixture",
    short: "A deterministic 450-document test batch matching Pangram 4.1's exact JSON format — not live API calls.",
    plainEnglish:
      "This built-in sample is generated locally (src/lib/fixtureCorpus.ts) using Pangram's public 4.1 response schema so anyone can explore the full workflow immediately without an API key or private documents. Score distributions are modeled on Pangram 4's published benchmarks: 306 real human docs (including 4 realistic borderline cases and 2 short notes so strictness tradeoffs are visible), 40 lightly grammar-edited docs, 50 pure-AI docs, 50 disguised-AI docs (including a harder ~14% subtle-humanizer tail), and 4 failed <50-word items.",
    example:
      "To evaluate real Pangram scores, upload any real GET /bulk/{id}/results JSON file in Step 1 — the exact same policy engine runs 100% locally on your live data.",
  },
  {
    id: "fpr",
    term: "False Positive Rate (FPR)",
    aka: "Mistakes on Real Humans",
    short: "How often a real human document gets wrongly accused of being AI.",
    plainEnglish:
      "The percentage of genuinely human-written documents that your policy flags by mistake. Even a 1% mistake rate is huge at scale: out of 75,000 papers, 1% means 750 innocent people wrongly flagged.",
    example:
      "If you test 300 real human essays and 0 get flagged, your observed FPR is 0.0%.",
  },
  {
    id: "wilson_ci",
    term: "Statistical Safety Margin (95% Bound)",
    aka: "Wilson Score Interval",
    short: "Shows the realistic worst-case mistake rate for your batch size, so small tests don't mislead you.",
    plainEnglish:
      "Testing only 15 human documents and seeing 0 mistakes does not prove your error rate is 0% — your test was simply too small. We use a standard statistical formula (the 95% Wilson score interval) to show the realistic upper bound of mistakes you could still hit in production.",
    example:
      "0 mistakes in 306 human docs gives a safe upper bound of 1.24%. Testing 1,000 human docs tightens it to 0.38%.",
  },
  {
    id: "humanizer",
    term: "Humanizer (Disguised AI)",
    aka: "AI Paraphraser / Bypass Tool",
    short: "Tools people use to rewrite ChatGPT text so it sounds casual and hides AI markers.",
    plainEnglish:
      "Products like StealthGPT or Undetectable AI rewrite AI-generated text with casual phrasing or deliberate quirks to fool standard detectors. Pangram 4.1 flags suspected humanizer passages separately via window-level humanizer scores.",
    example:
      "Publishers treat light grammar polish as harmless, but treat deliberate humanizer use as intentional deception.",
  },
  {
    id: "ai_assisted",
    term: "AI-Assisted (Copy-Editing)",
    aka: "Grammarly / Language Polish",
    short: "Human-written text that was polished for grammar or clarity with an AI tool.",
    plainEnglish:
      "Text authored by a real person who then used a grammar checker or writing assistant to tighten phrasing. Most hiring teams and academic publishers allow light AI-assisted copy-editing so non-native English (ESL) writers aren't penalized.",
    example:
      "An engineer writes their own cover letter, then uses Grammarly to fix typos and passive voice.",
  },
  {
    id: "pure_ai",
    term: "Pure AI (AI-Generated)",
    aka: "Synthetic Prose",
    short: "Text written directly by a large language model rather than a human author.",
    plainEnglish:
      "Passages generated from scratch by an LLM (like ChatGPT or Claude). Pangram separates this score (fraction_ai) from light editing (fraction_ai_assisted) so your rules can target one without punishing the other.",
    example:
      "A candidate pastes a job description into ChatGPT and submits the generated essay verbatim.",
  },
  {
    id: "window_span",
    term: "Window / Highlighted Span",
    aka: "Paragraph Segment",
    short: "An individual section of a document scored separately by Pangram.",
    plainEnglish:
      "Instead of giving only one mystery score for a whole document, Pangram breaks text into sections ('windows') and reports exact start/end character positions so a human reviewer can see which specific paragraph triggered a flag.",
    example:
      "Paragraph 1 is Human Written, while Paragraph 2 is flagged AI-Generated with 96% confidence.",
  },
  {
    id: "bulk_api",
    term: "Pangram Bulk API",
    aka: "POST /bulk (20% Off)",
    short: "Pangram's batch endpoint for scanning hundreds of documents asynchronously at a 20% discount.",
    plainEnglish:
      "When evaluating a batch of documents (such as a domain evaluation set or nightly queue), Pangram's Bulk API processes up to 1,000 billable units per job asynchronously for $0.04 per 100 words instead of $0.05.",
    example:
      "Export the JSON results from GET /bulk/{id}/results and drop them straight into Step 1 here.",
  },
  {
    id: "zero_egress",
    term: "Zero-Egress (100% Local)",
    aka: "Runs Only in Your Browser",
    short: "None of your uploaded files or documents ever leave your computer.",
    plainEnglish:
      "Every file parse, rule calculation, and chart runs locally in JavaScript inside your browser tab. There is no backend server storing or logging your candidate applications, manuscripts, or student essays.",
    example:
      "Even if you disconnect from the internet after loading the page, dropping a Bulk JSON file still works.",
  },
  {
    id: "policy_json",
    term: "Policy Artifact (policy.json)",
    aka: "Deployable Rules Config",
    short: "A structured rules file your engineering team drops straight into production.",
    plainEnglish:
      "Instead of hardcoding guesswork cutoffs, this app exports a versioned JSON rule file (pangram.policy.v1) plus zero-dependency Python and TypeScript evaluators that deterministically route every scored document to Pass, Human Review, or Escalate.",
    example:
      "Legal signs off on the numbers in Step 3, and Engineering commits the exported policy.json file.",
  },
  {
    id: "pareto",
    term: "Automatic Best-Rule Finder",
    aka: "Pareto Tradeoff Search",
    short: "Tests hundreds of rule combinations and shows only the best choices for your limits.",
    plainEnglish:
      "Because Pangram outputs 5 different scores per document, guessing sliders by hand wastes time and misses better combinations. The app automatically tests hundreds of threshold combinations, removes every strictly worse option (Pareto filtering), and hands you 3 clear choices: Strictest, Recommended, and Higher Catch.",
    example:
      "Option A: 0% mistakes, catches 84% of AI. Option B: 0% mistakes, reviews 4% more docs, catches 91% of AI.",
  },
  {
    id: "guardrail",
    term: "Minimum Word Guardrail",
    aka: "Short-Text Safety Floor",
    short: "Automatically passes very short notes because short text is too noisy to judge fairly.",
    plainEnglish:
      "AI detection becomes much less reliable on 2-sentence replies. Setting a minimum floor (e.g., 120–200 words) ensures short thank-you notes or brief answers are never falsely flagged.",
    example:
      "A 65-word referral note automatically passes instead of triggering a false alarm.",
  },
  {
    id: "ll144",
    term: "Hiring AI Laws (NYC LL144 / EEOC)",
    aka: "No Auto-Reject Compliance",
    short: "Employment laws restricting automated AI rejection without bias audits and human review.",
    plainEnglish:
      "NYC Local Law 144, EEOC Title VII guidance, and Illinois HB 3773 expose employers to legal liability if an AI score automatically rejects applicants or disproportionately flags non-native English speakers. Routing flags to human review keeps humans in control.",
    example:
      "Our Recruiting preset locks 'Never Auto-Reject' on and routes flagged answers to a live interview follow-up.",
  },
];

export const GLOSSARY_BY_ID: Record<GlossaryTermId, GlossaryEntry> = Object.fromEntries(
  GLOSSARY_ENTRIES.map((e) => [e.id, e])
) as Record<GlossaryTermId, GlossaryEntry>;
