import { useCallback, useEffect, useRef, useState } from "react";
import { domAnimation, LazyMotion, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import About from "./components/about/page";
import Projects from "./components/projects/page";
import Writings from "./components/writings/page";
import { entrance } from "./styles/motion";
import Worlds from "./worlds/Worlds";

const sections = {
  "who am i": <About />,
  "my work": <Projects />,
  writings: <Writings />,
};

type Section = keyof typeof sections;
const labels = Object.keys(sections) as Section[];
const paths: Record<Section, string> = {
  "who am i": "/",
  "my work": "/work",
  writings: "/writings",
};

function currentSection(): Section {
  const path = location.pathname.replace(/\/$/, "") || "/";
  return labels.find((label) => paths[label] === path) ?? "who am i";
}

const font = new URLSearchParams(location.search).get("font") ?? undefined;

export default function App() {
  const reducedMotion = useReducedMotion();
  const [active, setActive] = useState(currentSection);
  const [hovered, setHovered] = useState<Section | null>(null);
  const hoverTimer = useRef<number | undefined>(undefined);

  function cancelPendingHover() {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = undefined;
  }

  const resetHover = useCallback(() => {
    cancelPendingHover();
    setHovered(null);
  }, []);

  // Keep the current stroke intact while crossing a label or the gap between tabs.
  function scheduleHover(label: Section | null) {
    cancelPendingHover();
    if (label === hovered) return;
    hoverTimer.current = window.setTimeout(() => {
      hoverTimer.current = undefined;
      setHovered(label);
    }, 120);
  }

  useEffect(() => {
    const onPopState = () => {
      resetHover();
      setActive(currentSection());
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("blur", resetHover);
    window.addEventListener("pagehide", resetHover);
    return () => {
      cancelPendingHover();
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("blur", resetHover);
      window.removeEventListener("pagehide", resetHover);
    };
  }, [resetHover]);

  if (location.pathname.startsWith("/writings/") && location.pathname !== "/writings/") {
    return (
      <main className="portfolio min-h-screen" data-font={font}>
        <Writings path={location.pathname} />
      </main>
    );
  }

  return (
    <main className="portfolio flex h-screen justify-end" data-font={font}>
      <Worlds section={active} />
      <LazyMotion features={domAnimation}>
        <section className="portfolio-panel">
          <header className="portfolio-header">
            <m.h1
              {...entrance("title", reducedMotion)}
              className="portfolio-title type-title font-semibold"
            >
              Vincent<span className="max-xl:hidden">'s Portfolio</span>
              <span className="xl:hidden"> Qi</span>
            </m.h1>
            <m.nav
              {...entrance("tabs", reducedMotion)}
              className="portfolio-tabs"
              aria-label="Portfolio sections"
              onPointerLeave={resetHover}
              onPointerCancel={resetHover}
              onPointerDown={cancelPendingHover}
            >
              {labels.map((label) => (
                <button
                  key={label}
                  aria-pressed={active === label}
                  data-underlined={(hovered ?? active) === label}
                  onPointerEnter={(event) => {
                    if (event.pointerType !== "touch") scheduleHover(label);
                  }}
                  onPointerLeave={() => scheduleHover(null)}
                  onClick={() => {
                    resetHover();
                    if (label === active) return;
                    history.pushState(null, "", paths[label] + location.search);
                    setActive(label);
                  }}
                  className="portfolio-tab type-content leading-6 lg:leading-7"
                >
                  {label}
                  <svg aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none">
                    <path
                      d="M1.5 5.35 C14.1 5.65 31.6 6.05 49.7 5.22 C65.8 4.46 73.1 3.45 83 3.05 C80.7 3.83 72.42 6.57 66 7.5 C76.92 7.07 88.1 6.75 98.5 5.05"
                      pathLength="100"
                      strokeDasharray="100 102"
                      strokeWidth="2"
                      strokeLinecap="butt"
                      strokeLinejoin="round"
                      stroke="currentColor"
                      fill="none"
                    />
                  </svg>
                </button>
              ))}
            </m.nav>
          </header>
          <m.div
            {...entrance("body", reducedMotion || active === "who am i")}
            className="portfolio-body"
          >
            {labels.map((label) => (
              <div key={label} className={label === active ? "contents" : "hidden"}>
                {sections[label]}
              </div>
            ))}
          </m.div>
        </section>
      </LazyMotion>
    </main>
  );
}
