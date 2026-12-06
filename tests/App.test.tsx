import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
});
