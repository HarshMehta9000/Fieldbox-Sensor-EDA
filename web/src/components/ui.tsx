"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

export function Section({
  id,
  eyebrow,
  title,
  lede,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lede?: ReactNode;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <section id={id} className="scroll-mt-20 border-t border-white/5 py-16 sm:py-24">
      <motion.div
        initial={reduce ? undefined : { opacity: 0, y: 16 }}
        whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400/80">{eyebrow}</p>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          {title}
        </h2>
        {lede ? <div className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-400">{lede}</div> : null}
        <div className="mt-8">{children}</div>
      </motion.div>
    </section>
  );
}

export function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-white/8 bg-white/[0.02] p-4 backdrop-blur-sm sm:p-5 ${className}`}
    >
      {children}
    </div>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "default" | "ok" | "warn" | "fail" | "accent";
}) {
  const toneClass = {
    default: "text-white",
    ok: "text-emerald-400",
    warn: "text-amber-400",
    fail: "text-rose-400",
    accent: "text-cyan-300",
  }[tone];
  return (
    <div className="rounded-lg border border-white/8 bg-black/20 px-3 py-2.5">
      <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">{label}</p>
      <p className={`mt-1 font-mono text-lg tabular-nums leading-none ${toneClass}`}>{value}</p>
      {sub ? <p className="mt-1.5 font-mono text-[10px] text-zinc-500">{sub}</p> : null}
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  hint,
  accent = "#22d3ee",
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  hint?: string;
  accent?: string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">{label}</span>
        <span className="font-mono text-sm tabular-nums text-white">
          {format ? format(value) : value}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="fb-range mt-2 w-full"
        style={
          {
            "--fb-pct": `${pct}%`,
            "--fb-accent": accent,
          } as React.CSSProperties
        }
      />
      {hint ? <span className="mt-1 block font-mono text-[10px] text-zinc-500">{hint}</span> : null}
    </label>
  );
}

export function Toggle<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div>
      <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">{label}</p>
      <div
        role="radiogroup"
        aria-label={label}
        className="mt-2 inline-flex rounded-lg border border-white/10 bg-black/30 p-0.5"
      >
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={`relative rounded-md px-3 py-1.5 font-mono text-xs transition-colors ${
                active ? "text-black" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {active ? (
                <motion.span
                  layoutId={`toggle-${label}`}
                  className="absolute inset-0 rounded-md bg-cyan-400"
                  transition={{ type: "spring", stiffness: 400, damping: 32 }}
                />
              ) : null}
              <span className="relative z-10">{o.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Small badge showing whether a control still matches the repo's config.json. */
export function DefaultBadge({ isDefault }: { isDefault: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] ${
        isDefault
          ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
          : "border-amber-400/25 bg-amber-400/10 text-amber-300"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${isDefault ? "bg-emerald-400" : "bg-amber-400"}`} />
      {isDefault ? "config.json default" : "modified"}
    </span>
  );
}

/** Renders the narrator's **bold** markers without pulling in a markdown parser. */
export function NarrativeText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") ? (
          <strong key={i} className="font-semibold text-white">
            {p.slice(2, -2)}
          </strong>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}
