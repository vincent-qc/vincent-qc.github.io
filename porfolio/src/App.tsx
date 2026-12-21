import { lazy, Suspense, useState } from "react";
import About from "./components/about/page";
import Projects from "./components/projects/page";

const Writings = lazy(() => import("./components/Writings"));

const sections = {
  "who am i": About,
  "my work": Projects,
  writings: Writings,
};

const fonts = new Map([
  ["crimson", "Crimson Text"],
  ["lora", "Lora"],
  ["source", "Source Serif 4"],
  ["garamond", "EB Garamond"],
]);
const font = fonts.get(new URLSearchParams(location.search).get("font") ?? "") ?? "Lora";

export default function App() {
  const [active, setActive] = useState(
    /^\/writings\/?$/.test(location.pathname) ? "writings" : "who am i",
  );
  const style = { fontFamily: `"${font}", Georgia, serif` };
  if (location.pathname.startsWith("/writings/") && location.pathname !== "/writings/") {
    return (
      <main className="min-h-screen bg-white text-neutral-950" style={style}>
        <Suspense fallback={null}>
          <Writings path={location.pathname} />
        </Suspense>
      </main>
    );
  }

  const Page = sections[active as keyof typeof sections];

  return (
    <main
      className="flex h-screen justify-end bg-white text-neutral-950"
      style={style}
    >
      <section className="flex w-1/2 flex-col gap-4 py-20 pl-10 pr-20 lg:pt-32 max-[841px]:w-full">
        <header className="flex flex-col items-end">
          <h1 className="text-[250%] font-semibold sm:text-[350%]">
            Vincent<span className="max-[1261px]:hidden">'s Portfolio</span>
            <span className="min-[1261px]:hidden"> Qi</span>
          </h1>
          <nav className="flex flex-wrap justify-end gap-x-4 gap-y-2" aria-label="Portfolio sections">
            {Object.keys(sections).map((label) => (
              <button
                key={label}
                aria-pressed={active === label}
                onClick={() => {
                  const path = label === "writings" ? "/writings/" : "/";
                  history.replaceState(null, "", path + location.search);
                  setActive(label);
                }}
                className="cursor-pointer border-b-2 border-transparent text-[80%] transition-colors hover:border-current aria-pressed:border-current sm:text-[90%] lg:text-lg"
              >
                {label}
              </button>
            ))}
          </nav>
        </header>
        <Suspense fallback={null}>
          <Page />
        </Suspense>
      </section>
    </main>
  );
}
