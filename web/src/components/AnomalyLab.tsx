"use client";

// Element 1: a live port of SensorAnalyzer.detect_anomalies.
//
// The threshold slider and method toggle feed the same code path the Python
// pipeline uses, so the fences and counts here are what `run_analysis.sh` would
// print for those settings.

import { motion, useReducedMotion } from "framer-motion";
import { RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import {
  buildEnvelope,
  envelopeBandPath,
  envelopeLinePath,
  linearScale,
  ticks,
} from "@/lib/chart";
import {
  CONFIG,
  clockUTC,
  displayPrecision,
  SENSOR_THEME,
  type AnomalyMethod,
} from "@/lib/fieldbox";
import { useFieldbox } from "./FieldboxContext";
import { DefaultBadge, Panel, Section, Slider, Toggle } from "./ui";

const W = 900;
const H = 260;
const PAD_L = 54;
const PAD_R = 12;
const PAD_T = 14;
const PAD_B = 26;

export function AnomalyLab() {
  const { analysis, selected, setSelected, method, setMethod, threshold, setThreshold, reset } =
    useFieldbox();
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<{ x: number; timeMs: number; value: number } | null>(null);

  const entry = analysis.sensors.find((s) => s.sensor.name === selected)!;
  const { sensor, anomalies, stats } = entry;
  const theme = SENSOR_THEME[sensor.name];
  const dp = displayPrecision(sensor.name);

  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const t0 = sensor.times[0];
  const t1 = sensor.times[sensor.times.length - 1];

  // Y domain covers both the data and the current fences so the fence lines stay
  // on screen even at very low thresholds.
  const domain = useMemo(() => {
    const lo = Math.min(stats.min, anomalies.fenceLow);
    const hi = Math.max(stats.max, anomalies.fenceHigh);
    const pad = (hi - lo) * 0.08 || 1;
    return { lo: lo - pad, hi: hi + pad };
  }, [stats.min, stats.max, anomalies.fenceLow, anomalies.fenceHigh]);

  const y = linearScale(domain.lo, domain.hi, PAD_T + plotH, PAD_T);
  const x = linearScale(t0, t1, 0, plotW);

  const paths = useMemo(() => {
    const env = buildEnvelope(sensor.times, sensor.values, 700, t0, t1);
    return {
      band: envelopeBandPath(env, plotW, y),
      line: envelopeLinePath(env, plotW, y),
    };
    // y depends on the domain, which is derived above
  }, [sensor, t0, t1, plotW, y]);

  const anomalyPoints = useMemo(
    () =>
      anomalies.indices.map((i) => ({
        cx: x(sensor.times[i]),
        cy: y(sensor.values[i]),
        timeMs: sensor.times[i],
        value: sensor.values[i],
      })),
    [anomalies.indices, sensor, x, y],
  );

  const yTicks = ticks(domain.lo, domain.hi, 4);
  const isDefault =
    method === CONFIG.analysis.anomalyMethod && threshold === CONFIG.analysis.anomalyThreshold;

  return (
    <Section
      id="anomalies"
      eyebrow="02 / detector"
      title="Anomaly lab"
      lede={
        <>
          IQR flags a reading when it falls outside{" "}
          <span className="font-mono text-zinc-200">q1 - k*iqr</span> or{" "}
          <span className="font-mono text-zinc-200">q3 + k*iqr</span>. Z-score compares distance
          from the mean in population standard deviations, which is the convention the repo&apos;s
          numpy call uses. Drag k and watch the fences and the counts move across all{" "}
          {analysis.summary.totalRecords.toLocaleString("en-US")} readings.
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <Panel className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-mono text-sm text-white">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: theme.color }}
                aria-hidden
              />
              {theme.label}
              <span className="text-zinc-600">/</span>
              <span className="font-mono text-xs text-zinc-500">
                {method === "iqr" ? "IQR" : "z-score"} k={threshold.toFixed(1)}
              </span>
            </p>
            <p className="font-mono text-[11px] tabular-nums text-zinc-400">
              fence{" "}
              <span className="text-rose-300">
                [{anomalies.fenceLow.toFixed(dp)}, {anomalies.fenceHigh.toFixed(dp)}]
              </span>
            </p>
          </div>

          <div className="fb-scroll overflow-x-auto">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-[260px] w-full min-w-[560px]"
              role="img"
              aria-label={`${theme.label} over 24 hours with ${anomalies.count} anomalies flagged`}
              onMouseLeave={() => setHover(null)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const px = ((e.clientX - rect.left) / rect.width) * W - PAD_L;
                if (px < 0 || px > plotW) return setHover(null);
                const tMs = t0 + (px / plotW) * (t1 - t0);
                // nearest actual reading
                let lo = 0;
                let hi = sensor.times.length - 1;
                while (lo < hi) {
                  const mid = (lo + hi) >> 1;
                  if (sensor.times[mid] < tMs) lo = mid + 1;
                  else hi = mid;
                }
                const idx =
                  lo > 0 &&
                  Math.abs(sensor.times[lo - 1] - tMs) < Math.abs(sensor.times[lo] - tMs)
                    ? lo - 1
                    : lo;
                setHover({ x: px, timeMs: sensor.times[idx], value: sensor.values[idx] });
              }}
            >
              {/* y grid + labels */}
              {yTicks.map((tv) => (
                <g key={tv}>
                  <line
                    x1={PAD_L}
                    x2={W - PAD_R}
                    y1={y(tv)}
                    y2={y(tv)}
                    stroke="rgba(255,255,255,0.06)"
                    strokeWidth={1}
                  />
                  <text
                    x={PAD_L - 8}
                    y={y(tv)}
                    textAnchor="end"
                    dominantBaseline="middle"
                    className="fill-zinc-600 font-mono"
                    fontSize={9}
                  >
                    {tv.toFixed(dp > 3 ? 3 : dp)}
                  </text>
                </g>
              ))}

              {/* x labels every 4 hours */}
              {Array.from({ length: 7 }, (_, i) => {
                const tv = t0 + ((t1 - t0) * i) / 6;
                return (
                  <text
                    key={i}
                    x={PAD_L + x(tv)}
                    y={H - 8}
                    textAnchor="middle"
                    className="fill-zinc-600 font-mono"
                    fontSize={9}
                  >
                    {clockUTC(tv).slice(0, 5)}
                  </text>
                );
              })}

              <g transform={`translate(${PAD_L},0)`}>
                {/* fence band: the accepted region */}
                <motion.rect
                  x={0}
                  width={plotW}
                  initial={false}
                  animate={{
                    y: Math.max(y(anomalies.fenceHigh), PAD_T),
                    height: Math.max(
                      Math.min(y(anomalies.fenceLow), PAD_T + plotH) -
                        Math.max(y(anomalies.fenceHigh), PAD_T),
                      0,
                    ),
                  }}
                  transition={{ duration: reduce ? 0 : 0.25, ease: "easeOut" }}
                  fill="rgba(52,211,153,0.05)"
                />
                {[anomalies.fenceLow, anomalies.fenceHigh].map((f, i) => (
                  <motion.line
                    key={i}
                    x1={0}
                    x2={plotW}
                    initial={false}
                    animate={{ y1: y(f), y2: y(f) }}
                    transition={{ duration: reduce ? 0 : 0.25, ease: "easeOut" }}
                    stroke="rgb(251 113 133)"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                    opacity={0.75}
                  />
                ))}

                {/* mean line */}
                <line
                  x1={0}
                  x2={plotW}
                  y1={y(stats.mean)}
                  y2={y(stats.mean)}
                  stroke="rgb(52 211 153)"
                  strokeWidth={1}
                  opacity={0.5}
                />

                {/* the series */}
                <path d={paths.band} fill={theme.color} opacity={0.2} />
                <path
                  d={paths.line}
                  fill="none"
                  stroke={theme.color}
                  strokeWidth={1.2}
                  vectorEffect="non-scaling-stroke"
                />

                {/* flagged readings */}
                {anomalyPoints.map((p, i) => (
                  <motion.circle
                    key={`${p.timeMs}-${i}`}
                    cx={p.cx}
                    cy={p.cy}
                    r={3.4}
                    fill="rgb(251 113 133)"
                    stroke="#07090d"
                    strokeWidth={1}
                    initial={reduce ? undefined : { opacity: 0, scale: 0 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.2, delay: Math.min(i * 0.008, 0.4) }}
                  />
                ))}

                {hover ? (
                  <g>
                    <line
                      x1={hover.x}
                      x2={hover.x}
                      y1={PAD_T}
                      y2={PAD_T + plotH}
                      stroke="rgba(255,255,255,0.3)"
                      strokeWidth={1}
                    />
                    <circle cx={hover.x} cy={y(hover.value)} r={3} fill="#fff" />
                  </g>
                ) : null}
              </g>
            </svg>
          </div>

          <div className="mt-2 flex h-4 items-center justify-between font-mono text-[10px] text-zinc-500">
            <span>
              {hover
                ? `${clockUTC(hover.timeMs)} UTC / ${hover.value.toFixed(dp)} ${theme.unit}`
                : "hover the chart to inspect a reading"}
            </span>
            <span className="text-zinc-600">green band = accepted, dashed = fence</span>
          </div>
        </Panel>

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

            <div className="mt-4">
              <Toggle<AnomalyMethod>
                label="method"
                value={method}
                onChange={setMethod}
                options={[
                  { value: "iqr", label: "IQR" },
                  { value: "zscore", label: "z-score" },
                ]}
              />
            </div>

            <div className="mt-4">
              <Slider
                label="threshold k"
                value={threshold}
                min={0.5}
                max={5}
                step={0.1}
                onChange={setThreshold}
                format={(v) => v.toFixed(1)}
                hint={`config.json default is ${CONFIG.analysis.anomalyThreshold.toFixed(1)}`}
                accent={theme.color}
              />
            </div>

            <div className="mt-4 rounded-lg bg-black/30 p-3 font-mono text-[11px]">
              <p className="text-zinc-500">quartiles from {sensor.values.length.toLocaleString("en-US")} sorted values</p>
              <div className="mt-2 space-y-1">
                <KV k="q1" v={stats.q1.toFixed(dp)} />
                <KV k="q3" v={stats.q3.toFixed(dp)} />
                <KV k="iqr" v={stats.iqr.toFixed(dp)} />
                <KV k="mean" v={stats.mean.toFixed(dp)} />
                <KV k="std" v={stats.std.toFixed(dp)} />
              </div>
            </div>
          </Panel>

          <Panel>
            <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
              flagged per sensor
            </p>
            <div className="mt-3 space-y-2">
              {analysis.sensors.map((s) => {
                const th = SENSOR_THEME[s.sensor.name];
                const maxCount = Math.max(
                  ...analysis.sensors.map((z) => z.anomalies.count),
                  1,
                );
                const active = s.sensor.name === selected;
                return (
                  <button
                    key={s.sensor.name}
                    onClick={() => setSelected(s.sensor.name)}
                    className="block w-full text-left"
                    aria-pressed={active}
                  >
                    <div className="flex items-baseline justify-between font-mono text-[11px]">
                      <span className={active ? "text-white" : "text-zinc-400"}>{th.label}</span>
                      <span className="tabular-nums text-zinc-300">
                        {s.anomalies.count}
                        <span className="ml-1 text-zinc-600">
                          {s.anomalies.percentage.toFixed(2)}%
                        </span>
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/8">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ backgroundColor: th.color }}
                        initial={false}
                        animate={{ width: `${(s.anomalies.count / maxCount) * 100}%` }}
                        transition={{ duration: reduce ? 0 : 0.3 }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 border-t border-white/5 pt-2.5 font-mono text-[10px] leading-relaxed text-zinc-500">
              At the default k=3.0 the detector flags{" "}
              <span className="text-rose-300">{analysis.summary.totalAnomalies}</span> readings.
              Temperature&apos;s are all the identical value 21.50, a stuck reading rather than a
              real excursion.
            </p>
          </Panel>
        </div>
      </div>
    </Section>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-zinc-500">{k}</span>
      <span className="tabular-nums text-zinc-200">{v}</span>
    </div>
  );
}
