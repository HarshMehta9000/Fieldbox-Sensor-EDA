"use client";

// Element 2: a live port of SensorAnalyzer.check_quality plus config.json's
// quality_weights block. The point of the interaction is that the 85/100 every
// sensor scores is not a property of the signal, it is a property of one
// threshold: gap_threshold_seconds.

import { motion, useReducedMotion } from "framer-motion";
import { RotateCcw } from "lucide-react";
import { CONFIG, SENSOR_THEME, scoreTone } from "@/lib/fieldbox";
import { useFieldbox } from "./FieldboxContext";
import { DefaultBadge, Panel, Section, Slider } from "./ui";

export function QualityScorer() {
  const { analysis, gapThresholdSeconds, setGapThreshold, weights, setWeights, reset } =
    useFieldbox();
  const reduce = useReducedMotion();

  const isDefault =
    gapThresholdSeconds === CONFIG.analysis.gapThresholdSeconds &&
    weights.missingValues === CONFIG.qualityWeights.missingValues &&
    weights.duplicateTimestamps === CONFIG.qualityWeights.duplicateTimestamps &&
    weights.dataGapsPerGap === CONFIG.qualityWeights.dataGapsPerGap;

  const allPerfect = analysis.sensors.every((s) => s.quality.score === 100);

  return (
    <Section
      id="quality"
      eyebrow="03 / scoring"
      title="What a quality score actually measures"
      lede={
        <>
          The pipeline starts every sensor at 100 and subtracts: 10 if any value is missing, 10 if
          any timestamp repeats, and 5 for each data gap. This dataset has zero missing values and
          zero duplicate timestamps, so the entire deduction comes from gaps, which means the score
          is really a function of where you set the gap threshold. Push it past the longest outage
          and every sensor is suddenly perfect.
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <div className="space-y-4">
          <Panel>
            <div className="flex items-center justify-between gap-2">
              <DefaultBadge isDefault={isDefault} />
              {!isDefault ? (
                <button
                  onClick={reset}
                  className="flex items-center gap-1 font-mono text-[10px] text-zinc-500 transition-colors hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden />
                  reset
                </button>
              ) : null}
            </div>

            <div className="mt-4 space-y-4">
              <Slider
                label="gap_threshold_seconds"
                value={gapThresholdSeconds}
                min={5}
                max={300}
                step={1}
                onChange={setGapThreshold}
                format={(v) => `${v}s`}
                hint={`default ${CONFIG.analysis.gapThresholdSeconds}s / longest outage is 251s`}
                accent="#fbbf24"
              />
              <Slider
                label="weight: per gap"
                value={weights.dataGapsPerGap}
                min={0}
                max={25}
                step={1}
                onChange={(v) => setWeights({ ...weights, dataGapsPerGap: v })}
                format={(v) => `-${v}`}
                accent="#fbbf24"
              />
              <Slider
                label="weight: missing values"
                value={weights.missingValues}
                min={0}
                max={40}
                step={1}
                onChange={(v) => setWeights({ ...weights, missingValues: v })}
                format={(v) => `-${v}`}
                hint="inactive: this dataset has none"
                accent="#52525b"
              />
              <Slider
                label="weight: duplicate timestamps"
                value={weights.duplicateTimestamps}
                min={0}
                max={40}
                step={1}
                onChange={(v) => setWeights({ ...weights, duplicateTimestamps: v })}
                format={(v) => `-${v}`}
                hint="inactive: this dataset has none"
                accent="#52525b"
              />
            </div>
          </Panel>

          <Panel className="border-cyan-400/20 bg-cyan-400/[0.04]">
            <p className="font-mono text-[11px] uppercase tracking-wider text-cyan-300">
              fleet average
            </p>
            <motion.p
              key={analysis.summary.dataQualityAvg}
              initial={reduce ? undefined : { opacity: 0.4, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="mt-2 font-mono text-4xl tabular-nums leading-none text-white"
            >
              {analysis.summary.dataQualityAvg.toFixed(1)}
              <span className="text-xl text-zinc-600">/100</span>
            </motion.p>
            <p className="mt-2 font-mono text-[10px] leading-relaxed text-zinc-400">
              {allPerfect
                ? "Every gap now falls under the threshold, so nothing is deducted. The signal did not change: the definition did."
                : `Deducting for ${analysis.sensors[0].quality.gaps.length} gap(s) per sensor above ${gapThresholdSeconds}s.`}
            </p>
          </Panel>
        </div>

        <Panel className="min-w-0">
          <div className="space-y-3">
            {analysis.sensors.map(({ sensor, quality }) => {
              const theme = SENSOR_THEME[sensor.name];
              const tone = scoreTone(quality.score);
              const barColor =
                tone === "ok" ? "#34d399" : tone === "warn" ? "#fbbf24" : "#fb7185";
              return (
                <div key={sensor.name} className="rounded-lg border border-white/8 bg-black/20 p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="flex items-center gap-2 font-mono text-xs text-white">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: theme.color }}
                        aria-hidden
                      />
                      {theme.label}
                    </p>
                    <p className="font-mono text-sm tabular-nums" style={{ color: barColor }}>
                      {quality.score}
                      <span className="text-zinc-600">/100</span>
                    </p>
                  </div>

                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/8">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ backgroundColor: barColor }}
                      initial={false}
                      animate={{ width: `${quality.score}%` }}
                      transition={{ duration: reduce ? 0 : 0.35, ease: "easeOut" }}
                    />
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px]">
                    <span className="text-zinc-500">100 base</span>
                    {quality.deductions.length === 0 ? (
                      <span className="text-emerald-400">no deductions</span>
                    ) : (
                      quality.deductions.map((d) => (
                        <span key={d.label} className="text-amber-400">
                          -{d.points} <span className="text-zinc-500">{d.label}</span>
                        </span>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <MiniStat
              label="missing"
              value={analysis.sensors.reduce((a, s) => a + s.quality.missingValues, 0)}
            />
            <MiniStat
              label="duplicates"
              value={analysis.sensors.reduce((a, s) => a + s.quality.duplicateTimestamps, 0)}
            />
            <MiniStat
              label="gaps found"
              value={analysis.sensors.reduce((a, s) => a + s.quality.gaps.length, 0)}
              tone="amber"
            />
            <MiniStat
              label="downtime"
              value={`${analysis.summary.totalDowntimeSeconds.toFixed(0)}s`}
              tone="amber"
            />
          </div>
        </Panel>
      </div>
    </Section>
  );
}

function MiniStat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string | number;
  tone?: "default" | "amber";
}) {
  return (
    <div className="rounded-lg border border-white/8 bg-black/25 px-3 py-2">
      <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">{label}</p>
      <p
        className={`mt-1 font-mono text-base tabular-nums leading-none ${
          tone === "amber" ? "text-amber-400" : "text-white"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
