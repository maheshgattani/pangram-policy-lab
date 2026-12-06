import { useEffect, useRef, useState } from "react";
import { BookOpen, Menu, Moon, ShieldCheck, Sun, X } from "lucide-react";
import { Button, Container } from "../ui";

export type AppRoute = "/" | "/why";

interface AppHeaderProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenHelp: () => void;
  dark: boolean;
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{ route: AppRoute; label: string }> = [
  { route: "/", label: "Policy Builder" },
  { route: "/why", label: "What & Why" },
];

export function AppHeader({ route, onNavigate, onOpenHelp, dark, onToggleTheme }: AppHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || toggleRef.current?.contains(target)) return;
      setMobileOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  const handleNav = (next: AppRoute) => {
    setMobileOpen(false);
    onNavigate(next);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-surface">
      <Container width="lg" className="flex items-center justify-between gap-4 py-3">
        <button
          type="button"
          onClick={() => handleNav("/")}
          className="field-focus flex min-h-[44px] items-center gap-2.5 rounded-md text-left focus:outline-none"
        >
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-white">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="flex flex-col">
            <span className="font-display text-sm font-bold leading-tight text-text-primary sm:text-base">
              Pangram Policy Lab
            </span>
            <span className="font-mono text-[11px] leading-tight text-text-tertiary">
              3-Step AI Policy Builder
            </span>
          </span>
        </button>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                aria-current={active ? "page" : undefined}
                className={
                  active
                    ? "rounded-md bg-primary-light px-3.5 py-2 text-sm font-semibold text-accent-text transition-colors"
                    : "rounded-md px-3.5 py-2 text-sm font-semibold text-text-secondary transition-colors hover:bg-background hover:text-text-primary"
                }
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenHelp}
            className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-semibold text-text-secondary transition-colors hover:bg-background hover:text-text-primary"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Help &amp; Glossary
          </button>
        </nav>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={onToggleTheme}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            className="min-h-[44px] min-w-[44px] px-2.5"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>

          <button
            ref={toggleRef}
            type="button"
            aria-label="Toggle navigation"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-border bg-background text-text-primary md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </Container>

      {mobileOpen && (
        <div
          ref={panelRef}
          className="border-t border-border bg-surface px-4 py-3 shadow-lg md:hidden"
        >
          <nav className="flex flex-col gap-1.5" aria-label="Mobile navigation">
            {NAV_ITEMS.map((item) => {
              const active = route === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNav(item.route)}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "flex min-h-[44px] w-full items-center justify-between rounded-md bg-primary-light px-3.5 py-2.5 text-left text-sm font-semibold text-accent-text"
                      : "flex min-h-[44px] w-full items-center justify-between rounded-md px-3.5 py-2.5 text-left text-sm font-semibold text-text-secondary hover:bg-background hover:text-text-primary"
                  }
                >
                  <span>{item.label}</span>
                  {active && <span className="font-mono text-[11px] uppercase">Active</span>}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenHelp();
              }}
              className="flex min-h-[44px] w-full items-center gap-2 rounded-md px-3.5 py-2.5 text-left text-sm font-semibold text-text-secondary hover:bg-background hover:text-text-primary"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Help &amp; Glossary
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
