import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Lock,
  Scale,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { Badge, Button, Card, Container, StatCard } from "../ui";
import { TermLink } from "../components/TermLink";
import type { GlossaryTermId } from "../lib/glossary";

interface WhyViewProps {
  onBackToSimulator: () => void;
  onOpenHelp: (term?: GlossaryTermId) => void;
}

const URLS = {
  greenhouse:
    "https://www.greenhouse.com/newsroom/nine-in-ten-employers-believe-theyve-turned-away-real-candidates-as-ai-floods-job-applications",
  stanford: "https://arxiv.org/abs/2304.02819",
  vanderbilt:
    "https://www.vanderbilt.edu/brightspace/2023/08/16/guidance-on-ai-detection-and-why-were-disabling-turnitins-ai-detector/",
  nber: "https://www.nber.org/papers/w34223",
  pangram4: "https://arxiv.org/abs/2607.27183",
  arxiv: "https://blog.arxiv.org/2026/10/01/updated-rate-limit-policy/",
  hepi: "https://www.hepi.ac.uk/reports/student-generative-ai-survey-2026/",
};

const COMPETITOR_ROWS = [
  {
    vendor: "Pangram (Today)",
    batch: "Dashboard CSV / 100 files + Bulk REST/Python API",
    gap: "Leads on document and window accuracy; adding a calibration layer turns Bulk output into deployable team rules without custom scripts.",
  },
  {
    vendor: "GPTZero",
    batch: "Multi-file upload + /v2/predict/files",
    gap: "Returns raw probabilities only; no ground-truth mistake testing or deployable policy export.",
  },
  {
    vendor: "Copyleaks",
    batch: "CSV/XLSX + 3 fixed sensitivity presets",
    gap: "Coarse presets hide real domain mistake rates; no way to test rules against known-human baselines.",
  },
  {
    vendor: "Originality.ai",
    batch: "Bulk Scan CSV + Lite/Turbo toggle",
    gap: "Exports raw scores only; accuracy drops sharply under strict ≤0.5% human-mistake caps (NBER w34223).",
  },
  {
    vendor: "Turnitin",
    batch: "LMS bulk + globally locked <20% mask",
    gap: "Thresholds are hardcoded globally by Turnitin — institutions cannot calibrate policies to their own data.",
  },
  {
    vendor: "Winston AI",
    batch: "Single-item API + doc upload",
    gap: "No batch threshold calibration, no mistake-rate testing, and no configurable routing policy.",
  },
];

function SourceLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-0.5 font-semibold text-accent-text hover:underline"
    >
      <span>{children}</span>
      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
    </a>
  );
}

export function WhyView({ onBackToSimulator, onOpenHelp }: WhyViewProps) {
  return (
    <div className="py-6 sm:py-8">
      <Container width="lg" className="space-y-8">
        {/* Top Editorial Header */}
        <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">Methodology &amp; Architecture</Badge>
              <Badge variant="neutral">Pangram 4.1 Bulk API</Badge>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
              Why Policy Calibration Matters for AI Detection
            </h1>
            <p className="text-sm text-text-secondary">
              Pangram already leads on detection accuracy (
              <SourceLink href={URLS.pangram4}>0.0041% FPR on Pangram 4</SourceLink>) and ships CSV/file
              uploads in its dashboard. Adding a{" "}
              <strong className="font-semibold text-text-primary">
                post-scan Policy &amp;{" "}
                <TermLink term="fpr" onOpenTerm={onOpenHelp}>
                  FPR
                </TermLink>{" "}
                Calibration layer
              </strong>{" "}
              lets teams turn Bulk API scores into clear, auditable review rules without re-scanning.
            </p>
          </div>

          <Button
            variant="primary"
            size="md"
            onClick={onBackToSimulator}
            className="min-h-[44px] shrink-0 gap-2 whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" />
            Open Policy Builder
          </Button>
        </div>

        {/* 1. The Problem in Verified Numbers (with inline source links!) */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-text-primary">
            1. Why Teams Struggle to Turn Detection Scores Into Policy
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Hiring False-Reject Fear"
              value="90%"
              delta="Greenhouse '26"
              deltaTone="danger"
              hint={
                <span>
                  U.S. employers believe they turned away real candidates mistaken as AI (n=1,347).{" "}
                  <SourceLink href={URLS.greenhouse}>Read report</SourceLink>
                </span>
              }
              icon={<ShieldAlert className="h-4 w-4" />}
            />
            <StatCard
              label={
                <span className="inline-flex items-center gap-1">
                  Legacy ESL Mistake Rate
                  <TermLink term="fpr" onOpenTerm={onOpenHelp} iconOnly label="Explain False Positive Rate" />
                </span>
              }
              value="61.2%"
              delta="Stanford Study"
              deltaTone="warning"
              hint={
                <span>
                  Average FPR across 7 legacy detectors on real human TOEFL essays (97% flagged by ≥1).{" "}
                  <SourceLink href={URLS.stanford}>Read paper</SourceLink>
                </span>
              }
              icon={<Scale className="h-4 w-4" />}
            />
            <StatCard
              label="1% Error Rate at Scale"
              value="750/yr"
              delta="Vanderbilt"
              deltaTone="warning"
              hint={
                <span>
                  1% × 75,000 papers/yr = <strong>750 human papers falsely flagged/yr</strong> — why
                  Vanderbilt turned off Turnitin.{" "}
                  <SourceLink href={URLS.vanderbilt}>Read notice</SourceLink>
                </span>
              }
              icon={<ShieldAlert className="h-4 w-4" />}
            />
            <StatCard
              label="Strict ≤0.5% FPR Benchmark"
              value="Pangram"
              delta="NBER w34223"
              deltaTone="success"
              hint={
                <span>
                  Only detector sustaining high recall under an exogenous ≤0.5% FPR cap (2–3× lower cost/TP).{" "}
                  <SourceLink href={URLS.nber}>Read paper</SourceLink>
                </span>
              }
              icon={<Sparkles className="h-4 w-4" />}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="space-y-2">
              <div className="font-display text-sm font-bold text-text-primary">
                Recruiting Compliance (
                <TermLink term="ll144" onOpenTerm={onOpenHelp}>
                  LL144 &amp; EEOC
                </TermLink>
                )
              </div>
              <p className="text-xs leading-relaxed text-text-secondary">
                Under NYC Local Law 144 (<code className="font-mono">6 RCNY § 5-300</code>), EEOC Title VII
                4/5ths disparate-impact rules, and Illinois HB 3773 (eff. Jan 2026), auto-rejecting candidates
                on a binary AI score creates direct legal risk. Teams need documented human-in-the-loop rules (
                <code className="font-mono">ALLOW / HUMAN_REVIEW / ESCALATE</code>) that tolerate{" "}
                <TermLink term="ai_assisted" onOpenTerm={onOpenHelp}>
                  grammar copy-editing
                </TermLink>
                .
              </p>
            </Card>
            <Card className="space-y-2">
              <div className="font-display text-sm font-bold text-text-primary">
                Publishing &amp;{" "}
                <TermLink term="humanizer" onOpenTerm={onOpenHelp}>
                  Humanizer
                </TermLink>{" "}
                Double Penalty
              </div>
              <p className="text-xs leading-relaxed text-text-secondary">
                Springer Nature, Elsevier, IEEE, and COPE explicitly permit light AI copy-editing while
                penalizing undisclosed{" "}
                <TermLink term="pure_ai" onOpenTerm={onOpenHelp}>
                  Pure AI
                </TermLink>{" "}
                generation and treating deliberate humanizer evasion as deceptive misconduct. Fixed server
                verdicts cannot express org-specific policies.
              </p>
            </Card>
            <Card className="space-y-2">
              <div className="font-display text-sm font-bold text-text-primary">
                Why Calibration Amplifies Pangram&apos;s Accuracy
              </div>
              <p className="text-xs leading-relaxed text-text-secondary">
                Independent research (<SourceLink href={URLS.nber}>NBER w34223</SourceLink>) showed Pangram is
                the <em>only</em> detector holding high recall under an exogenous{" "}
                <code className="font-mono">FPR ≤ 0.5%</code> cap, while submission volumes surge (
                <SourceLink href={URLS.arxiv}>arXiv 2× in 2 yrs</SourceLink>;{" "}
                <SourceLink href={URLS.hepi}>HEPI 94% student GenAI</SourceLink>). Self-serve calibration
                lets organizations verify that accuracy on their own writing in minutes.
              </p>
            </Card>
          </div>
        </section>

        {/* 2. How Policy Calibration Extends Existing Detection Workflows */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-text-primary">
            2. How Policy Calibration Extends Existing Detection Workflows
          </h2>
          <Card className="space-y-4">
            <div className="tint-primary rounded-md border p-4 text-xs leading-relaxed text-text-secondary">
              <strong className="text-text-primary">
                Why transparent threshold calibration works uniquely well with Pangram:
              </strong>{" "}
              Independent evaluation (<SourceLink href={URLS.nber}>NBER w34223</SourceLink>) shows legacy
              detectors lose recall sharply under a strict ≤0.5% human-mistake cap, so most tools rely on
              fixed scores or locked presets. Because Pangram&apos;s accuracy holds up at ultra-low mistake
              rates, organizations can calibrate thresholds openly on their own labeled writing and ship
              defensible review policies.
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wide text-text-tertiary">
                    <th className="py-2 pr-3">Detector</th>
                    <th className="px-2 py-2">Current Batch Surface</th>
                    <th className="py-2 pl-2">Policy &amp; Calibration Gap</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {COMPETITOR_ROWS.map((row) => (
                    <tr key={row.vendor}>
                      <td className="py-2.5 pr-3 font-semibold text-text-primary whitespace-nowrap">
                        {row.vendor}
                      </td>
                      <td className="px-2 py-2.5 text-text-secondary">{row.batch}</td>
                      <td className="py-2.5 pl-2 text-text-secondary">{row.gap}</td>
                    </tr>
                  ))}
                  <tr className="tint-success">
                    <td className="py-2.5 pr-3 font-bold text-text-primary whitespace-nowrap">
                      Pangram Policy Lab
                      <div className="mt-1">
                        <Badge variant="success">Policy Layer</Badge>
                      </div>
                    </td>
                    <td className="px-2 py-2.5 font-medium text-text-primary">
                      Sits above <code className="font-mono">pangram.com/dashboard</code> &amp;{" "}
                      <code className="font-mono">{"GET /bulk/{id}/results"}</code>
                    </td>
                    <td className="py-2.5 pl-2 font-medium text-text-primary">
                      Lets teams verify human mistake rates + safety margin, pick optimal rules without
                      re-scanning, and export a deployable <code className="font-mono">policy.json</code>.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </section>

        {/* 3. How It Works Under the Hood */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-text-primary">
            3. How It Works Under the Hood
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="space-y-2">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-text-primary">
                <Cpu className="h-4 w-4 text-accent-text" />
                <TermLink term="pareto" onOpenTerm={onOpenHelp}>
                  Automatic Best-Rule Finder
                </TermLink>
              </div>
              <p className="text-xs leading-relaxed text-text-secondary">
                Instead of guessing 5 interacting knobs by hand, teams state plain-English limits (max human
                mistakes and max review workload). The app automatically tests hundreds of Pangram 4.1 cutoff
                combinations in &lt;16ms and keeps only the best tradeoff options.
              </p>
            </Card>

            <Card className="space-y-2">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-text-primary">
                <CheckCircle2 className="h-4 w-4 text-success" />
                Honest Stats &amp;{" "}
                <TermLink term="window_span" onOpenTerm={onOpenHelp}>
                  Highlighted Passages
                </TermLink>
              </div>
              <p className="text-xs leading-relaxed text-text-secondary">
                Calculates a{" "}
                <TermLink term="wilson_ci" onOpenTerm={onOpenHelp}>
                  statistical safety margin
                </TermLink>{" "}
                so small batches never overpromise 0% error, keeps failed or too-short items visible as{" "}
                <em>Skipped</em>, and renders passage-level highlights safely even when documents contain
                emojis or special characters.
              </p>
            </Card>

            <Card className="space-y-2">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-text-primary">
                <Lock className="h-4 w-4 text-accent-text" />
                <TermLink term="zero_egress" onOpenTerm={onOpenHelp}>
                  Zero-Egress Architecture
                </TermLink>
              </div>
              <p className="text-xs leading-relaxed text-text-secondary">
                Runs 100% locally inside your browser so uploaded Bulk JSON results and confidential
                documents never leave your machine — and can drop cleanly same-origin alongside{" "}
                <code className="font-mono">pangram.com</code> to connect directly to{" "}
                <code className="font-mono">POST /bulk</code>.
              </p>
            </Card>
          </div>
        </section>
      </Container>
    </div>
  );
}
