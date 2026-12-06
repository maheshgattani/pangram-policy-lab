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
});
