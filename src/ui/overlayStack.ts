const openStack: string[] = [];
let savedBodyOverflow: string | null = null;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

/**
 * Registers an open modal or drawer in the global overlay stack, locks body
 * scrolling cleanly via reference counting, and returns a z-index strictly
 * above every previously opened overlay.
 */
export function registerOverlay(id: string): number {
  const existingIdx = openStack.indexOf(id);
  if (existingIdx !== -1) {
    openStack.splice(existingIdx, 1);
  }
  if (openStack.length === 0 && typeof document !== "undefined") {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  openStack.push(id);
  return 2000 + openStack.length * 10;
}

export function unregisterOverlay(id: string): void {
  const idx = openStack.indexOf(id);
  if (idx !== -1) {
    openStack.splice(idx, 1);
  }
  if (openStack.length === 0 && typeof document !== "undefined" && savedBodyOverflow !== null) {
    document.body.style.overflow = savedBodyOverflow;
    savedBodyOverflow = null;
  }
}

export function isTopOverlay(id: string): boolean {
  return openStack.length > 0 && openStack[openStack.length - 1] === id;
}

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true"
  );
}

export function trapFocusInContainer(container: HTMLElement | null, e: KeyboardEvent): void {
  if (!container || e.key !== "Tab") return;
  const focusables = getFocusableElements(container);
  if (focusables.length === 0) {
    e.preventDefault();
    container.focus();
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement as HTMLElement | null;

  if (e.shiftKey) {
    if (!active || active === first || !container.contains(active)) {
      e.preventDefault();
      last.focus();
    }
  } else if (!active || active === last || !container.contains(active)) {
    e.preventDefault();
    first.focus();
  }
}
