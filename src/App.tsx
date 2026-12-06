import { useEffect, useMemo, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Footer } from "./ui";
import { AppHeader, type AppRoute } from "./components/AppHeader";
import { HelpGlossaryDrawer } from "./components/HelpGlossaryDrawer";
import { buildCalibrationCorpus } from "./lib/fixtureCorpus";
import type { GlossaryTermId } from "./lib/glossary";
import { SimulatorView } from "./views/SimulatorView";
import { WhyView } from "./views/WhyView";

function readInitialRoute(): AppRoute {
  if (typeof window === "undefined") return "/";
  const hash = window.location.hash;
  if (hash === "#/") return "/";
  if (hash === "#/why") return "/why";
  if (window.location.pathname.replace(/\/+$/, "") === "/why") return "/why";
  return "/";
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(readInitialRoute);
  const [dark, setDark] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [focusedTerm, setFocusedTerm] = useState<GlossaryTermId | null>(null);

  const defaultCorpus = useMemo(() => buildCalibrationCorpus(), []);

  useEffect(() => {
    const onPopState = () => setRoute(readInitialRoute());
    window.addEventListener("popstate", onPopState);
    window.addEventListener("hashchange", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("hashchange", onPopState);
    };
  }, []);

  const navigate = (next: AppRoute) => {
    if (next !== route) {
      setRoute(next);
      try {
        window.history.pushState({}, "", next);
      } catch {
        window.location.hash = next === "/why" ? "#/why" : "#/";
      }
      try {
        window.scrollTo?.({ top: 0, behavior: "smooth" });
      } catch {
        // jsdom does not implement scrollTo
      }
    }
  };

  const openHelp = (term?: GlossaryTermId) => {
    setFocusedTerm(term ?? null);
    setHelpOpen(true);
  };

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.setAttribute("data-mode", next ? "dark" : "light");
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", next ? "#0D1830" : "#2563EB");
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-text-primary">
      <AppHeader
        route={route}
        onNavigate={navigate}
        onOpenHelp={() => openHelp()}
        dark={dark}
        onToggleTheme={toggleTheme}
      />

      <main className="flex-1">
        {route === "/why" && (
          <WhyView
            onBackToSimulator={() => navigate("/")}
            onOpenHelp={openHelp}
          />
        )}
        <div hidden={route === "/why"} className={route === "/why" ? "hidden" : undefined}>
          <SimulatorView
            defaultCorpus={defaultCorpus}
            onNavigateWhy={() => navigate("/why")}
            onOpenHelp={openHelp}
          />
        </div>
      </main>

      <Footer
        variant="surface"
        brand={
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-display text-base font-bold text-text-primary">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary text-white">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              Pangram Policy Lab
            </div>
            <p className="max-w-xs text-xs leading-relaxed text-text-secondary">
              Zero-egress Pangram 4.1 3-step policy builder &amp; FPR calibration tool. Runs 100% locally in
              your browser with zero backend custody.
            </p>
          </div>
        }
        columns={[
          {
            heading: "Explore",
            links: [
              { label: "3-Step Policy Builder", href: "/", onClick: () => navigate("/") },
              { label: "What & Why", href: "/why", onClick: () => navigate("/why") },
            ],
          },
          {
            heading: "Pangram Resources",
            links: [
              { label: "Pangram Bulk API Docs", href: "https://docs.pangram.com/api-reference/bulk-api", external: true },
              { label: "Pangram Python SDK", href: "https://github.com/pangramlabs/pangram-sdk", external: true },
              { label: "Pangram Pricing", href: "https://www.pangram.com/pricing", external: true },
            ],
          },
        ]}
        bottomLeft={
          <span className="font-mono text-[11px] text-text-tertiary">
            Open-source utility · Not affiliated with Pangram Labs
          </span>
        }
        bottomRight={
          <span className="font-mono text-[11px] text-text-tertiary">
            Zero-egress · 100% client-side
          </span>
        }
      />

      <HelpGlossaryDrawer
        open={helpOpen}
        focusedTerm={focusedTerm}
        onClose={() => setHelpOpen(false)}
      />
    </div>
  );
}
