"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowDown, Cpu } from "lucide-react";
import { useMemo } from "react";
import { buildEnvelope, envelopeBandPath, envelopeLinePath, linearScale } from "@/lib/chart";
import { CONFIG, SENSOR_THEME } from "@/lib/fieldbox";
import { useFieldbox } from "./FieldboxContext";
import { LiveTicker } from "./LiveTicker";

const STRIP_W = 1000;
const STRIP_H = 34;

/** One thin full-width trace per sensor, each scaled to its own range. */
function SensorStrips() {
  const { analysis } = useFieldbox();
  const reduce = useReducedMotion();

  const strips = useMemo(
    () =>
      analysis.sensors.map(({ sensor, stats }) => {
        const t0 = sensor.times[0];
        const t1 = sensor.times[sensor.times.length - 1];
        const env = buildEnvelope(sensor.times, sensor.values, 420, t0, t1);
        const pad = (stats.max - stats.min) * 0.12 || 1;
        const y = linearScale(stats.min - pad, stats.max + pad, STRIP_H - 2, 2);
        return {
          name: sensor.name,
          band: envelopeBandPath(env, STRIP_W, y),
          line: envelopeLinePath(env, STRIP_W, y),
        };
      }),
    [analysis],
  );

  return (
    <div className="space-y-1.5">
      {strips.map((s, i) => {
        const theme = SENSOR_THEME[s.name];
        return (
          <div key={s.name} className="flex items-center gap-3">
            <span className="w-[86px] shrink-0 text-right font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              {theme.label}
            </span>
            <svg
              viewBox={`0 0 ${STRIP_W} ${STRIP_H}`}
              preserveAspectRatio="none"
              className="h-[34px] w-full"
              aria-hidden
            >
              <path d={s.band} fill={theme.color} opacity={0.18} />
              <motion.path
                d={s.line}
                fill="none"
                stroke={theme.color}
                strokeWidth={1.1}
                vectorEffect="non-scaling-stroke"
                initial={reduce ? undefined : { pathLength: 0, opacity: 0 }}
                animate={reduce ? undefined : { pathLength: 1, opacity: 1 }}
                transition={{ duration: 1.6, delay: 0.15 * i, ease: "easeOut" }}
              />
            </svg>
          </div>
        );
      })}
    </div>
  );
}

export function Hero() {
  const { analysis } = useFieldbox();
  const { summary } = analysis;
  const span = analysis.sensors[0];

  return (
    <div id="top" className="relative pt-12 sm:pt-16">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-400/8 px-3 py-1 font-mono text-[11px] text-cyan-300">
          <Cpu className="h-3.5 w-3.5" aria-hidden />
          site {CONFIG.siteId} / box {CONFIG.boxId}
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 font-mono text-[11px] text-zinc-400">
          <span className="relative flex h-1.5 w-1.5">
            <span className="fb-pulse absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </span>
          computed in browser, no backend
        </span>
      </div>

      <h1 className="mt-6 max-w-4xl text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
        A field sensor box went quiet three times in one day.
        <span className="block text-zinc-500">This page finds it, live.</span>
      </h1>

      <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-400">
        The <span className="font-mono text-zinc-200">fieldbox-sensor-eda</span> pipeline runs
        quality checks, IQR anomaly detection, correlation analysis, and a plain English narrator
        over raw IoT telemetry. Every number below is recomputed in your browser from the repo&apos;s
        real{" "}
        <span className="font-mono text-zinc-200">
          {summary.totalRecords.toLocaleString("en-US")}
        </span>{" "}
        readings. Move any control and the analysis, and its prose, change with it.
      </p>

      <div className="mt-8 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <HeroStat label="Sensors" value={summary.totalSensors} />
        <HeroStat label="Readings" value={summary.totalRecords.toLocaleString("en-US")} />
        <HeroStat label="Span" value={`${span.quality.durationHours.toFixed(2)}h`} />
        <HeroStat
          label="Avg quality"
          value={`${summary.dataQualityAvg.toFixed(1)}`}
          sub="/100"
          tone="warn"
        />
        <HeroStat label="Anomalies" value={summary.totalAnomalies} tone="rose" />
        <HeroStat
          label="Uptime"
          value={`${summary.uptimePercent.toFixed(2)}%`}
          tone="emerald"
        />
      </div>

      <div className="mt-10 rounded-xl border border-white/8 bg-white/[0.02] p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
            All five sensors, full 24 hours
          </p>
          <p className="font-mono text-[10px] text-zinc-600">
            each trace scaled to its own range
          </p>
        </div>
        <SensorStrips />
      </div>

      <div className="mt-6">
        <LiveTicker />
      </div>

      <a
        href="#overview"
        className="mt-10 inline-flex items-center gap-2 font-mono text-xs text-zinc-500 transition-colors hover:text-cyan-300"
      >
        <ArrowDown className="h-3.5 w-3.5" aria-hidden />
        start with the sensors
      </a>
    </div>
  );
}

function HeroStat({
  label,
  value,
  sub,
  tone = "white",
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: "white" | "warn" | "rose" | "emerald";
}) {
  const toneClass = {
    white: "text-white",
    warn: "text-amber-400",
    rose: "text-rose-400",
    emerald: "text-emerald-400",
  }[tone];
  return (
    <div className="rounded-lg border border-white/8 bg-black/25 px-3 py-2.5">
      <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">{label}</p>
      <p className={`mt-1 font-mono text-xl tabular-nums leading-none ${toneClass}`}>
        {value}
        {sub ? <span className="text-sm text-zinc-600">{sub}</span> : null}
      </p>
    </div>
  );
}
