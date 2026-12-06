import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "../src/App";

beforeAll(() => {
  window.scrollTo = () => {};
});

afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
  window.location.hash = "";
  document.documentElement.removeAttribute("data-mode");
});

describe("Pangram Policy Lab (3-Step Guided Flow)", () => {
  it("walks cleanly through Step 1 (Ready Sample) -> Step 2 (Safety Rules) -> Step 3 (Recommended Policy)", () => {
    render(<App />);

    // Step 1: Choose or Upload (Steps 2 & 3 locked until prior steps complete)
    expect(screen.getByRole("heading", { name: /Turn Pangram Scores Into a Ready-to-Use Policy/i })).toBeTruthy();
    expect((screen.getByRole("button", { name: /Set Safety Rules/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: /Get Your Policy/i }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Use Ready Sample Batch & Continue/i }));

    // Step 2: Set Safety Rules (Step 2 unlocked, Step 3 still locked until policy generated)
    expect(screen.getByRole("heading", { name: /What kind of writing are you screening/i })).toBeTruthy();
    expect((screen.getByRole("button", { name: /Set Safety Rules/i }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: /Get Your Policy/i }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Hiring & Recruiting/i }));
    fireEvent.click(screen.getByRole("button", { name: /Generate Recommended Policy/i }));

    // Step 3: Policy Output + Plain-English Impact Tiles (all 3 steps unlocked)
    expect((screen.getByRole("button", { name: /Get Your Policy/i }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText(/What This Policy Does to Every Incoming Document/i)).toBeTruthy();
    expect(screen.getByText(/Mistakes on Real Humans/i)).toBeTruthy();
    expect(screen.getByText(/AI & Disguised AI Caught/i)).toBeTruthy();

    // Expand optional Document Inspector and open Highlighted Passages Drawer
    fireEvent.click(screen.getByRole("button", { name: /Inspect Individual Documents/i }));
    const triageTable = screen.getByRole("table", { name: /Document triage table/i });
    const firstRow = triageTable.querySelector("tbody tr");
    expect(firstRow).toBeTruthy();
    fireEvent.click(firstRow!);

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Highlighted Passages/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Close drawer/i }));
  });

  it("supports inline Bulk JSON upload in Step 1 and policy export in Step 3", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /Fill 12-Doc Sample JSON/i }));
    fireEvent.click(screen.getByRole("button", { name: /Load My JSON & Continue/i }));
    expect(screen.getByText(/Uploaded Batch \(12 docs/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Generate Recommended Policy/i }));
    expect(screen.getByText(/Next: Put This Policy Into Production/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Python Code/i }));
    expect(screen.getByText(/Export Production Policy/i)).toBeTruthy();
    expect(screen.getByText(/def evaluate_pangram_result/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /^TypeScript$/i }));
    expect(screen.getByText(/evaluatePangramResult/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Close$/i }));
  });

  it("opens Help & Plain-English Glossary drawer from header and inline term links", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /Pangram Bulk JSON/i }));
    expect(screen.getByText(/Help Guide & Plain-English Glossary/i)).toBeTruthy();
    expect(screen.getByText(/How to Use This Tool \(3 Simple Steps\)/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Close drawer/i }));
  });

  it("navigates to What & Why page with inline source links and toggles Dark mode", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /^What & Why$/i }));
    expect(screen.getByRole("heading", { name: /Why Policy Calibration Matters for AI Detection/i })).toBeTruthy();
    expect(screen.getByText(/750\/yr/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Read notice/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Open Policy Builder/i }));
    expect(screen.getByRole("heading", { name: /Turn Pangram Scores Into a Ready-to-Use Policy/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Switch to dark mode/i }));
    expect(document.documentElement.getAttribute("data-mode")).toBe("dark");
  });

  it("applies domain preset on unlabeled JSON, warns on mismatched CSV, re-locks Step 3 on rule edit, and supports keyboard triage + confusion matrix skipped column", () => {
    render(<App />);

    // Open paste boxes and load an unlabeled single BulkResultItem + mismatched CSV
    fireEvent.click(screen.getByRole("button", { name: /Or paste raw JSON \/ CSV/i }));
    const sampleWords = Array.from({ length: 180 }, (_, i) => `word${i}`).join(" ");
    const unlabeledPayload = JSON.stringify({
      bulk_id: "unlabeled-test",
      items: [
        {
          index: 0,
          id: "u-1",
          task_id: "tsk_1",
          stage: "STAGE_SUCCESS",
          error: null,
          result: {
            stage: "STAGE_SUCCESS",
            version: "4.1",
            text: sampleWords,
            headline: "Mixed",
            prediction: "Mixed",
            prediction_short: "Mixed",
            fraction_ai: 0.3,
            fraction_ai_assisted: 0.1,
            fraction_human: 0.6,
            num_ai_segments: 1,
            num_ai_assisted_segments: 0,
            num_human_segments: 1,
            windows: [
              {
                text: sampleWords,
                label: "AI-Generated",
                ai_assistance_score: 0.8,
                confidence: "High",
                start_index: 0,
                end_index: sampleWords.length,
                word_count: 180,
                token_length: 220,
              },
            ],
          },
        },
      ],
    });

    fireEvent.change(screen.getByLabelText(/Pangram Bulk Results JSON/i), {
      target: { value: unlabeledPayload },
    });
    fireEvent.change(screen.getByLabelText(/Optional Known-Labels CSV/i), {
      target: { value: "id,ground_truth\nwrong-id,human" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Load My JSON & Continue/i }));

    // CSV mismatch warning appears on Step 2
    expect(screen.getByText(/Ground-truth CSV notice/i)).toBeTruthy();

    // Generate policy -> uses Publishing preset (25% Pure AI, NOT degenerate 75%!)
    fireEvent.click(screen.getByRole("button", { name: /Generate Recommended Policy/i }));
    expect(screen.getByText(/Using domain preset defaults/i)).toBeTruthy();
    expect(screen.getByText(/25%–55% Pure AI/i)).toBeTruthy();

    // Going back to Step 2 and editing rules re-locks Step 3
    fireEvent.click(screen.getByRole("button", { name: /Edit Rules/i }));
    fireEvent.click(screen.getByRole("button", { name: /Hiring & Recruiting/i }));
    expect((screen.getByRole("button", { name: /Get Your Policy/i }) as HTMLButtonElement).disabled).toBe(true);

    // Go back to Step 1 and load the ready 450-doc sample to verify keyboard triage + Skipped column + slider clamping
    fireEvent.click(screen.getByRole("button", { name: /Back to Step 1/i }));
    fireEvent.click(screen.getByRole("button", { name: /Use Ready Sample Batch & Continue/i }));
    fireEvent.click(screen.getByRole("button", { name: /Generate Recommended Policy/i }));

    // Open document inspector and open drawer via Enter key on row
    fireEvent.click(screen.getByRole("button", { name: /Inspect Individual Documents/i }));
    const triageTable = screen.getByRole("table", { name: /Document triage table/i });
    const firstRow = triageTable.querySelector("tbody tr")!;
    fireEvent.keyDown(firstRow, { key: "Enter" });
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Close drawer/i }));

    // Open Advanced panel -> Skipped column present and slider invariant holds
    fireEvent.click(screen.getByRole("button", { name: /Advanced: Tradeoff Chart/i }));
    expect(screen.getByRole("columnheader", { name: /^Skipped$/i })).toBeTruthy();
    const revAiSlider = screen.getByLabelText(/Send to Review: Pure AI cutoff/i) as HTMLInputElement;
    const escAiSlider = screen.getByLabelText(/Escalate: Pure AI cutoff/i) as HTMLInputElement;
    fireEvent.change(revAiSlider, { target: { value: "85" } });
    expect(Number(escAiSlider.value)).toBeGreaterThanOrEqual(85);
  });

  it("navigates cleanly via footer links without hash URL pollution and preserves builder progress across /why", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Use Ready Sample Batch & Continue/i }));
    fireEvent.click(screen.getByRole("button", { name: /Generate Recommended Policy/i }));
    expect(screen.getByText(/Your Recommended Policy Rules/i)).toBeTruthy();

    const footerWhy = screen.getByRole("link", { name: /^What & Why$/i });
    fireEvent.click(footerWhy);
    expect(window.location.pathname).toBe("/why");
    expect(window.location.hash).toBe("");
    expect(screen.getByRole("heading", { name: /Why Policy Calibration Matters for AI Detection/i })).toBeTruthy();

    const footerBuilder = screen.getByRole("link", { name: /3-Step Policy Builder/i });
    fireEvent.click(footerBuilder);
    expect(window.location.pathname).toBe("/");
    expect(window.location.hash).toBe("");
    // Step 3 progress is preserved after returning from /why
    expect(screen.getByText(/Your Recommended Policy Rules/i)).toBeTruthy();
  });

  it("closes only topmost stacked drawer on Escape, preserves scroll lock, and clears stale search across dataset switches", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Use Ready Sample Batch & Continue/i }));
    fireEvent.click(screen.getByRole("button", { name: /Generate Recommended Policy/i }));

    // Open triage table, enter a search query, and open EvidenceDrawer
    fireEvent.click(screen.getByRole("button", { name: /Inspect Individual Documents/i }));
    const searchBox = screen.getByLabelText(/Filter documents/i) as HTMLInputElement;
    fireEvent.change(searchBox, { target: { value: "pilot-001" } });
    expect(searchBox.value).toBe("pilot-001");

    const firstRow = screen.getByRole("table", { name: /Document triage table/i }).querySelector("tbody tr")!;
    fireEvent.click(firstRow);
    expect(screen.getAllByRole("dialog").length).toBe(1);
    expect(document.body.style.overflow).toBe("hidden");

    // Open HelpGlossaryDrawer ON TOP of EvidenceDrawer via TermLink inside EvidenceDrawer
    fireEvent.click(screen.getByRole("button", { name: /Explain Highlighted Passages/i }));
    expect(screen.getAllByRole("dialog").length).toBe(2);

    // Single Escape closes ONLY HelpGlossaryDrawer, keeping EvidenceDrawer open & body scroll locked
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getAllByRole("dialog").length).toBe(1);
    expect(screen.getByRole("heading", { name: /Highlighted Passages/i })).toBeTruthy();
    expect(document.body.style.overflow).toBe("hidden");

    // Second Escape closes EvidenceDrawer and releases scroll lock
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryAllByRole("dialog").length).toBe(0);
    expect(document.body.style.overflow).toBe("");

    // Switching dataset in Step 1 clears the stale search query
    fireEvent.click(screen.getByRole("button", { name: /Choose Data/i }));
    fireEvent.click(screen.getByRole("button", { name: /Fill 12-Doc Sample JSON/i }));
    fireEvent.click(screen.getByRole("button", { name: /Load My JSON & Continue/i }));
    fireEvent.click(screen.getByRole("button", { name: /Generate Recommended Policy/i }));
    const refreshedSearch = screen.getByLabelText(/Filter documents/i) as HTMLInputElement;
    expect(refreshedSearch.value).toBe("");
  });

  it("shows honest No human labels badge on AI-only batches and exposes escalate humanizer + AI-assisted sliders", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Or paste raw JSON \/ CSV/i }));
    const words = Array.from({ length: 180 }, (_, i) => `word${i}`).join(" ");
    const makeAiItem = (idx: number, fractionAi: number, humScore: number) => ({
      index: idx,
      id: `ai-${idx + 1}`,
      task_id: `tsk_${idx}`,
      stage: "STAGE_SUCCESS",
      error: null,
      result: {
        stage: "STAGE_SUCCESS",
        version: "4.1",
        text: words,
        headline: "AI",
        prediction: "AI",
        prediction_short: "AI",
        fraction_ai: fractionAi,
        fraction_ai_assisted: 0.1,
        fraction_human: 1 - fractionAi - 0.1,
        num_ai_segments: 2,
        num_ai_assisted_segments: 0,
        num_human_segments: 0,
        windows: [
          {
            text: words.slice(0, 200),
            label: "AI-Generated",
            ai_assistance_score: 0.9,
            confidence: "High",
            start_index: 0,
            end_index: 200,
            word_count: 90,
            token_length: 110,
            is_humanized: humScore >= 0.5,
            humanizer_score: humScore,
          },
          {
            text: words.slice(200),
            label: "AI-Generated",
            ai_assistance_score: 0.85,
            confidence: "High",
            start_index: 200,
            end_index: words.length,
            word_count: 90,
            token_length: 110,
            is_humanized: false,
            humanizer_score: 0.1,
          },
        ],
      },
    });
    const aiOnlyJson = JSON.stringify({
      bulk_id: "ai-only",
      items: [makeAiItem(0, 0.85, 0.1), makeAiItem(1, 0.35, 0.65), makeAiItem(2, 0.2, 0.45)],
    });
    const aiOnlyCsv = "id,ground_truth\nai-1,pure_ai\nai-2,humanized\nai-3,pure_ai";

    fireEvent.change(screen.getByLabelText(/Pangram Bulk Results JSON/i), { target: { value: aiOnlyJson } });
    fireEvent.change(screen.getByLabelText(/Optional Known-Labels CSV/i), { target: { value: aiOnlyCsv } });
    fireEvent.click(screen.getByRole("button", { name: /Load My JSON & Continue/i }));
    fireEvent.click(screen.getByRole("button", { name: /Generate Recommended Policy/i }));

    // Should warn that no cutoff met the 22% queue cap on a 100% AI batch, and never claim 0.00% mistakes
    expect(screen.getByText(/No cutoff satisfies both strict limits simultaneously/i)).toBeTruthy();
    expect(screen.queryByText(/0\.00% mistakes/i)).toBeNull();
    expect(screen.getAllByText(/No human labels/i).length).toBeGreaterThan(0);

    // Open Advanced sliders and verify Escalate Humanizer + AI-Assisted sliders exist and clamp cleanly
    fireEvent.click(screen.getByRole("button", { name: /Advanced: Tradeoff Chart/i }));
    const revHumSlider = screen.getByLabelText(/Review: Disguised AI \(humanizer\) cutoff/i) as HTMLInputElement;
    const escHumSlider = screen.getByLabelText(/Escalate: Disguised AI \(humanizer\) cutoff/i) as HTMLInputElement;
    const revAssistSlider = screen.getByLabelText(/Review: AI-assisted \(copy-edit\) cutoff/i) as HTMLInputElement;
    expect(revAssistSlider).toBeTruthy();
    fireEvent.change(revHumSlider, { target: { value: "88" } });
    expect(Number(escHumSlider.value)).toBeGreaterThanOrEqual(88);
    // User can now independently lower Escalate Disguised AI back down (clamping review down with it)
    fireEvent.change(escHumSlider, { target: { value: "60" } });
    expect(Number(revHumSlider.value)).toBeLessThanOrEqual(60);
  });

  it("supports native drag-and-drop for .json and optional .csv files on Step 1 and rejects unsupported types", async () => {
    render(<App />);
    expect(screen.getByText(/Drag & drop \.json \(and optional \.csv labels\) here/i)).toBeTruthy();

    const dropzone = screen.getByTestId("bulk-dropzone");

    // Drag over shows active drop prompt
    fireEvent.dragOver(dropzone, { dataTransfer: { dropEffect: "copy" } });
    expect(screen.getByText(/Drop your \.json or \.csv file to load locally/i)).toBeTruthy();

    // Dropping an unsupported file surfaces a clear error
    const badFile = new File(["binary"], "report.pdf", { type: "application/pdf" });
    fireEvent.drop(dropzone, { dataTransfer: { files: [badFile] } });
    await waitFor(() => {
      expect(screen.getByText(/Please drop a Pangram Bulk Results \.json file/i)).toBeTruthy();
    });

    // Dropping valid .json + .csv files populates both and loads into Step 2
    const words = Array.from({ length: 170 }, (_, i) => `term${i}`).join(" ");
    const bulkPayload = JSON.stringify({
      bulk_id: "bulk_dnd_1",
      offset: 0,
      limit: 10,
      total_items: 1,
      items: [
        {
          index: 0,
          id: "dnd-1",
          task_id: "tsk_dnd",
          stage: "STAGE_SUCCESS",
          error: null,
          result: {
            stage: "STAGE_SUCCESS",
            version: "4.1",
            text: words,
            headline: "Human",
            prediction: "Human",
            prediction_short: "Human",
            fraction_ai: 0.02,
            fraction_ai_assisted: 0.03,
            fraction_human: 0.95,
            num_ai_segments: 0,
            num_ai_assisted_segments: 0,
            num_human_segments: 1,
            windows: [
              {
                text: words,
                label: "Human Written",
                ai_assistance_score: 0.02,
                confidence: "High",
                start_index: 0,
                end_index: words.length,
                word_count: 170,
                token_length: 170,
              },
            ],
          },
        },
      ],
    });
    const jsonFile = new File([bulkPayload], "batch.json", { type: "application/json" });
    Object.defineProperty(jsonFile, "text", { value: async () => bulkPayload });
    const csvPayload = "id,ground_truth\ndnd-1,human";
    const csvFile = new File([csvPayload], "labels.csv", { type: "text/csv" });
    Object.defineProperty(csvFile, "text", { value: async () => csvPayload });

    fireEvent.drop(dropzone, { dataTransfer: { files: [jsonFile, csvFile] } });

    await waitFor(() => {
      expect(screen.getByText(/batch\.json \+ labels\.csv/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Load My JSON & Continue/i }));
    expect(screen.getByText(/Uploaded Batch \(1 docs · bulk_dnd_1\)/i)).toBeTruthy();
  });
});
