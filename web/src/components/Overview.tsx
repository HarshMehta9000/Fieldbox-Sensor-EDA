"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useMemo } from "react";
import { histogram } from "@/lib/chart";
import { displayPrecision, SENSOR_THEME, scoreTone } from "@/lib/fieldbox";
import { useFieldbox } from "./FieldboxContext";
import { Section } from "./ui";

/** Value distribution as a compact bar strip, drawn from the sorted values. */
function DistributionStrip({
  sortedValues,
  color,
  bins = 44,
}: {
  sortedValues: Float64Array;
  color: string;
  bins?: number;
}) {
  const { counts } = useMemo(() => histogram(sortedValues, bins), [sortedValues, bins]);
  const max = Math.max(...counts, 1);
  return (
    <div className="flex h-8 items-end gap-[1.5px]" aria-hidden>
      {counts.map((c, i) => (
        <div
          key={i}
          className="flex-1 rounded-sm transition-all"
          style={{
            height: `${Math.max((c / max) * 100, 2)}%`,
            backgroundColor: color,
            opacity: c === 0 ? 0.12 : 0.35 + (c / max) * 0.55,
          }}
        />
      ))}
    </div>
  );
}

export function Overview() {
  const { analysis, selected, setSelected } = useFieldbox();
  const reduce = useReducedMotion();

  return (
    <Section
      id="overview"
      eyebrow="01 / the fleet"
      title="Five sensors, one box, one day"
      lede={
        <>
          Every card is recomputed from the raw readings as you change any control on this page.
          Select one to drive the anomaly lab and the narrator below. The distribution strip is a
          real histogram of that sensor&apos;s values, which is where the quantisation becomes
          visible: the accelerometers resolve to a handful of discrete levels, while pressure and
          gas move continuously.
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {analysis.sensors.map(({ sensor, quality, anomalies, stats, sampling }, i) => {
          const theme = SENSOR_THEME[sensor.name];
          const active = selected === sensor.name;
          const tone = scoreTone(quality.score);
          const dp = displayPrecision(sensor.name);
          const uniqueCount = new Set(sensor.values).size;

          return (
            <motion.button
              key={sensor.name}
              onClick={() => setSelected(sensor.name)}
              aria-pressed={active}
              initial={reduce ? undefined : { opacity: 0, y: 12 }}
              whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.05 }}
              className={`group relative overflow-hidden rounded-xl border p-4 text-left transition-colors ${
                active
                  ? "border-cyan-400/45 bg-cyan-400/[0.05]"
                  : "border-white/8 bg-white/[0.02] hover:border-white/20"
              }`}
            >
              {active ? (
                <motion.span
                  layoutId="overview-active"
                  className="absolute inset-x-0 top-0 h-[2px]"
                  style={{ backgroundColor: theme.color }}
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              ) : null}

              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-2 font-mono text-sm text-white">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: theme.color }}
                      aria-hidden
                    />
                    {theme.label}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-zinc-500">{sensor.name}</p>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-1 font-mono text-[11px] tabular-nums ${
                    tone === "ok"
                      ? "bg-emerald-400/10 text-emerald-300"
                      : tone === "warn"
                        ? "bg-amber-400/10 text-amber-300"
                        : "bg-rose-400/10 text-rose-300"
                  }`}
                >
                  {quality.score}/100
                </span>
              </div>

              <div className="mt-3.5">
                <DistributionStrip sortedValues={sensor.sorted} color={theme.color} />
              </div>

              <dl className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono text-[11px]">
                <Row label="mean" value={`${stats.mean.toFixed(dp)} ${theme.unit}`} />
                <Row label="std" value={stats.std.toFixed(dp)} />
                <Row label="min" value={stats.min.toFixed(dp)} />
                <Row label="max" value={stats.max.toFixed(dp)} />
                <Row label="cv" value={`${stats.cvPercent.toFixed(2)}%`} />
                <Row label="interval" value={`${sampling.meanIntervalSeconds.toFixed(2)}s`} />
                <Row label="levels" value={uniqueCount.toLocaleString("en-US")} />
                <Row
                  label="anomalies"
                  value={anomalies.count.toString()}
                  tone={anomalies.count > 0 ? "rose" : "muted"}
                />
              </dl>

              <p className="mt-3 border-t border-white/5 pt-2.5 font-mono text-[10px] text-zinc-500">
                {quality.totalRecords.toLocaleString("en-US")} readings over{" "}
                {quality.durationHours.toFixed(2)}h
                {quality.gaps.length > 0 ? (
                  <span className="text-amber-400/80"> / {quality.gaps.length} gaps</span>
                ) : null}
              </p>
            </motion.button>
          );
        })}

        {/* Fleet roll-up, sharing the same grid so the row stays balanced. */}
        <div className="rounded-xl border border-white/8 bg-gradient-to-br from-cyan-400/[0.07] to-transparent p-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-cyan-300">
            Fleet roll-up
          </p>
          <p className="mt-3 font-mono text-3xl tabular-nums leading-none text-white">
            {analysis.summary.dataQualityAvg.toFixed(1)}
            <span className="text-lg text-zinc-600">/100</span>
          </p>
          <p className="mt-1 font-mono text-[10px] text-zinc-500">mean quality across sensors</p>
          <dl className="mt-4 space-y-1.5 font-mono text-[11px]">
            <Row
              label="readings"
              value={analysis.summary.totalRecords.toLocaleString("en-US")}
            />
            <Row label="anomalies" value={analysis.summary.totalAnomalies.toString()} />
            <Row
              label="flagged sensors"
              value={`${analysis.summary.sensorsWithAnomalies} of ${analysis.summary.totalSensors}`}
            />
            <Row
              label="downtime"
              value={`${analysis.summary.totalDowntimeSeconds.toFixed(0)}s`}
              tone="amber"
            />
            <Row
              label="uptime"
              value={`${analysis.summary.uptimePercent.toFixed(3)}%`}
              tone="emerald"
            />
          </dl>
        </div>
      </div>
    </Section>
  );
}

function Row({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "muted" | "rose" | "amber" | "emerald";
}) {
  const toneClass = {
    default: "text-zinc-200",
    muted: "text-zinc-500",
    rose: "text-rose-400",
    amber: "text-amber-400",
    emerald: "text-emerald-400",
  }[tone];
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-zinc-500">{label}</dt>
      <dd className={`tabular-nums ${toneClass}`}>{value}</dd>
    </div>
  );
}
