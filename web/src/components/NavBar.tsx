"use client";

import { Activity, Code2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useFieldbox } from "./FieldboxContext";

const LINKS = [
  { href: "#overview", label: "Overview" },
  { href: "#anomalies", label: "Anomaly lab" },
  { href: "#quality", label: "Quality" },
  { href: "#blackout", label: "Blackout" },
  { href: "#correlations", label: "Correlations" },
  { href: "#narrator", label: "Narrator" },
];

export function NavBar() {
  const { analysis } = useFieldbox();
  const [active, setActive] = useState<string>("#overview");

  useEffect(() => {
    const sections = LINKS.map((l) => document.querySelector(l.href)).filter(
      (el): el is Element => Boolean(el),
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActive(`#${visible.target.id}`);
      },
      { rootMargin: "-45% 0px -50% 0px", threshold: [0, 0.25, 0.5, 1] },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b border-white/8 bg-[#07090d]/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <a href="#top" className="flex shrink-0 items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="fb-pulse absolute inline-flex h-full w-full rounded-full bg-cyan-400" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" />
          </span>
          <span className="font-mono text-sm font-medium tracking-tight text-white">
            fieldbox<span className="text-cyan-400">.eda</span>
          </span>
        </a>

        <nav className="fb-scroll -mx-1 hidden flex-1 items-center gap-1 overflow-x-auto px-1 md:flex">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className={`whitespace-nowrap rounded-md px-2.5 py-1.5 font-mono text-xs transition-colors ${
                active === l.href
                  ? "bg-white/8 text-white"
                  : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <span className="hidden items-center gap-1.5 font-mono text-[11px] text-zinc-400 sm:flex">
            <Activity className="h-3.5 w-3.5 text-emerald-400" aria-hidden />
            <span className="tabular-nums text-emerald-400">
              {analysis.summary.uptimePercent.toFixed(2)}%
            </span>
            <span className="text-zinc-600">uptime</span>
          </span>
          <a
            href="https://github.com/HarshMehta9000/Fieldbox-Sensor-EDA"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1.5 font-mono text-[11px] text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden sm:inline">Repo</span>
          </a>
        </div>
      </div>
    </header>
  );
}
