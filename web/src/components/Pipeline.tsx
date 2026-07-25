"use client";

// Grounding section: what the repo actually runs, and which stage each interactive
// element above corresponds to. Keeps the page honest about being a port rather
// than a reimagining.

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useFieldbox } from "./FieldboxContext";
import { Panel, Section } from "./ui";

const STAGES = [
  {
    module: "data_formatter.py",
    stage: "Formatter",
    detail: "Explodes ISO timestamps into date, time, hour and weekday columns.",
    surfaced: "Timestamps are decoded to 1ms precision for every chart on this page.",
  },
  {
    module: "eda_template.py",
    stage: "Analyzer",
    detail: "SensorAnalyzer: quality checks, IQR or z-score anomalies, correlation matrix.",
    surfaced: "Powers the anomaly lab, the quality scorer, and the correlation matrix.",
  },
  {
    module: "report_converter.py",
    stage: "Reporter",
    detail: "Turns the JSON report into Markdown and per topic CSV tables.",
    surfaced: "The stat blocks and score breakdowns mirror those tables.",
  },
  {
    module: "narrator.py",
    stage: "Narrator",
    detail: "Threshold cascade that writes one plain English paragraph per sensor.",
    surfaced: "Ported branch for branch into the narrator section.",
  },
];

export function Pipeline() {
  const { analysis } = useFieldbox();
  const reduce = useReducedMotion();

  return (
    <Section
      id="pipeline"
      eyebrow="07 / provenance"
      title="Everything here is a port, not a mock"
      lede={
        <>
          The repo is a Python pipeline driven by shell scripts:{" "}
          <span className="font-mono text-zinc-200">./scripts/run_analysis.sh</span> chains four
          modules over the CSVs in <span className="font-mono text-zinc-200">data/</span>. This page
          reimplements the analytical stages in TypeScript and runs them against the same committed
          dataset, in the browser, with no server involved.
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {STAGES.map((s, i) => (
          <motion.div
            key={s.module}
            initial={reduce ? undefined : { opacity: 0, y: 10 }}
            whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4, delay: i * 0.06 }}
          >
            <Panel className="h-full">
              <div className="flex items-center gap-2">
                <span className="rounded bg-cyan-400/12 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="font-mono text-xs text-white">{s.stage}</p>
                <ArrowRight className="h-3 w-3 text-zinc-600" aria-hidden />
                <p className="font-mono text-[10px] text-zinc-500">{s.module}</p>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{s.detail}</p>
              <p className="mt-2 border-t border-white/5 pt-2 font-mono text-[10px] leading-relaxed text-cyan-300/70">
                {s.surfaced}
              </p>
            </Panel>
          </motion.div>
        ))}
      </div>

      <Panel className="mt-3">
        <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
          how the data gets here
        </p>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          The five raw CSVs total 2.1MB, which is too much to ship as text. Across all{" "}
          {analysis.summary.totalRecords.toLocaleString("en-US")} readings there are only{" "}
          <span className="font-mono text-zinc-200">558</span> distinct values, because the hardware
          quantises heavily: Acceleration X resolves to just{" "}
          <span className="font-mono text-zinc-200">
            {new Set(analysis.sensors[0].sensor.values).size}
          </span>{" "}
          discrete levels over the whole day. So each sensor ships a dictionary of its unique values
          at full float precision plus a compact index string, which is about 99KB gzipped for the
          entire dataset and keeps every recomputed statistic bit identical to the pipeline&apos;s
          pandas output.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { k: "raw CSVs", v: "2.1 MB" },
            { k: "shipped, gzipped", v: "99 KB" },
            { k: "distinct values", v: "558" },
            { k: "aligned rows", v: "12,349" },
          ].map((x) => (
            <div key={x.k} className="rounded-lg border border-white/8 bg-black/25 px-3 py-2">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">{x.k}</p>
              <p className="mt-1 font-mono text-sm tabular-nums text-white">{x.v}</p>
            </div>
          ))}
        </div>
      </Panel>
    </Section>
  );
}
