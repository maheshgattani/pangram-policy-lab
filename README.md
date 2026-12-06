# Pangram Policy Lab

**Live App:** https://pangram-policy-lab.web.app/

A 100% client-side policy calibration workbench for [Pangram 4.1 Bulk API](https://docs.pangram.com/api-reference/bulk-api) results. Test human false-positive rates (with 95% Wilson Score confidence bounds), compare Pareto-optimal threshold tradeoffs without re-scanning documents, inspect highlighted window-level evidence, and export production-ready `policy.json` configs alongside zero-dependency Python and TypeScript evaluators.

---

## Why This Exists

Pangram returns rich document- and window-level signals (`fraction_ai`, `fraction_ai_assisted`, `windows[].is_humanized`, `windows[].humanizer_score`), yet teams still have to translate raw scores into defensible routing rules (`ALLOW` / `HUMAN_REVIEW` / `ESCALATE`) that fit their domain—whether recruiting (NYC LL144 / EEOC), academic publishing (Nature / Elsevier / COPE), or higher education.

Pangram Policy Lab lets teams calibrate those thresholds offline against their own labeled evaluation set before shipping a single line of routing logic.

## Key Features

- **3-Step Guided Calibration Flow**
  1. **Choose Data:** Start immediately with a deterministic 450-document synthetic fixture matching Pangram 4.1's `BulkResultsPage` schema (including native/ESL human writing, benign grammar copy-editing, pure AI, humanized AI, and short/failed items), or load your own `GET /bulk/{id}/results` JSON + optional `id,ground_truth` CSV locally in the browser.
  2. **Set Safety Rules:** Choose domain presets (*Hiring & Recruiting*, *Publishing & Journals*, *Universities & Education*) and a safety vs. catch priority (*Strictest on Human Safety*, *Recommended Balance*, or *Maximum AI Catch*), with optional custom overrides.
  3. **Get Your Policy:** Review plain-English routing lanes, exact human mistake counts + 95% Wilson CI upper bounds, Pareto-optimal tradeoff alternatives, Unicode-safe highlighted window spans, and exportable artifacts.
- **Zero-Dependency Production Exports:** Export versioned `pangram.policy.v1` JSON plus drop-in **Python 3** (`evaluate_pangram_result`) and **TypeScript** (`evaluatePangramResult`) evaluators with inline usage examples.
- **Human-in-the-Loop by Design:** Every exported policy sets `"auto_reject_prohibited": true` and routes flagged items strictly to `HUMAN_REVIEW` or `ESCALATE`.
- **100% Client-Side & Zero-Egress:** All parsing, statistical bounds, Pareto optimization, and span highlighting run locally in the browser. No documents, labels, or API payloads ever leave your device.

---

## Quickstart

Requires Node.js 18+.

```bash
git clone https://github.com/maheshgattani/pangram-policy-lab.git
cd pangram-policy-lab
npm install
npm run dev
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start local Vite dev server |
| `npm run typecheck` | Run strict TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run Vitest unit and component test suite |
| `npm run build` | Typecheck and build production bundle into `dist/` |
| `npm run preview` | Preview the production `dist/` build locally |

---

## Using the Exported Policy in Production

Export `policy.json` (plus the Python or TypeScript evaluator) from Step 3 and invoke it directly after each Pangram `v3` or Bulk API response:

### Python

```python
verdict = evaluate_pangram_result(pangram_item)
if verdict["decision"] == "ESCALATE":
    route_priority_review(doc_id, verdict["rule_id"])
elif verdict["decision"] == "HUMAN_REVIEW":
    route_human_queue(doc_id, verdict["rule_id"])
elif verdict["decision"] == "ALLOW":
    advance_submission(doc_id)
```

### TypeScript

```ts
const { decision, ruleId } = evaluatePangramResult(pangramItem);
if (decision === "ESCALATE") await queuePriorityReview(docId, ruleId);
else if (decision === "HUMAN_REVIEW") await queueReviewer(docId, ruleId);
else if (decision === "ALLOW") await advanceSubmission(docId);
```

### Exported `pangram.policy.v1` Schema

```json
{
  "schema_version": "pangram.policy.v1",
  "policy_id": "publishing-nature-cope-v1",
  "name": "Publishing (Nature / Elsevier / COPE)",
  "auto_reject_prohibited": true,
  "guardrails": {
    "min_word_count": 150,
    "min_ai_windows_for_escalate": 2
  },
  "thresholds": {
    "review_fraction_ai": 0.25,
    "escalate_fraction_ai": 0.55,
    "review_fraction_ai_assisted": 0.7,
    "protect_copy_editing": true,
    "review_humanizer_score": 0.5,
    "escalate_humanizer_score": 0.72,
    "escalate_on_humanizer": true
  },
  "actions": {
    "ALLOW": "Pass to Editorial Peer Review",
    "HUMAN_REVIEW": "Editor Disclosure & Span Verification",
    "ESCALATE": "Editorial Integrity Hold + Provenance Query"
  }
}
```

---

## Project Structure

```text
├── public/
│   └── favicon.svg                 # SVG app icon
├── src/
│   ├── components/                 # Header, evidence drawer, glossary drawer, Pareto chart, export modal
│   ├── lib/
│   │   ├── bulkParser.ts           # Pangram BulkResultsPage JSON + ground-truth CSV parser
│   │   ├── fixtureCorpus.ts        # Deterministic 450-doc synthetic Pangram 4.1 calibration batch
│   │   ├── glossary.ts             # Plain-English terminology & sample provenance guide
│   │   ├── policyEngine.ts         # Deterministic evaluator, Pareto optimizer, TS & Python codegen
│   │   ├── stats.ts                # 95% Wilson Score CI & Unicode code-point span slicer
│   │   └── types.ts                # Pangram 4.1 Bulk API & policy config types
│   ├── styles/
│   │   └── tokens.css              # Light & Dark CSS custom property tokens
│   ├── ui/                         # Self-contained accessible UI primitives
│   └── views/
│       ├── SimulatorView.tsx       # 3-step guided policy builder
│       └── WhyView.tsx             # Methodology & architecture reference
└── tests/
    ├── App.test.tsx                # End-to-end UI flow & progressive step-locking tests
    └── policyEngine.test.ts        # Stats, parser, policy engine, Pareto & codegen tests
```

---

## Disclaimer & License

Independent open-source utility built against Pangram's public 4.1 Bulk API schema. Not affiliated with or endorsed by Pangram Labs.

Released under the [MIT License](./LICENSE).
