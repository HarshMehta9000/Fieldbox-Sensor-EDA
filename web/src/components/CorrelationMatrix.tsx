"use client";

// Element 4: a live port of SensorAnalyzer._plot_correlations.
//
// The repo does something subtle here worth surfacing: the five sensors do not
// share a clock, so before correlating it reindexes each series onto the union of
// every timestamp using nearest neighbour matching. That union is 12,349 rows,
// larger than any single sensor's 8,542. Click a cell to see the scatter that
// produces the coefficient.

import { motion, useReducedMotion } from "framer-motion";
import { useMemo, useState } from "react";
import { linearScale, strideIndices } from "@/lib/chart";
import { displayPrecision, SENSOR_THEME, type SensorName } from "@/lib/fieldbox";
import { useFieldbox } from "./FieldboxContext";
import { Panel, Section } from "./ui";

const SC = 260;
const SC_PAD = 30;

/** Blue for negative, red for positive, matching the repo's coolwarm centred at 0. */
function coolwarm(r: number): string {
  const t = Math.max(-1, Math.min(1, r));
  if (t >= 0) {
    const a = 0.1 + t * 0.72;
    return `rgba(251, 113, 133, ${a})`;
  }
  const a = 0.1 + -t * 0.72;
  return `rgba(56, 189, 248, ${a})`;
}

export function CorrelationMatrix() {
  const { analysis, correlation } = useFieldbox();
  const reduce = useReducedMotion();
  const names = analysis.sensors.map((s) => s.sensor.name);
  const [pair, setPair] = useState<[number, number]>([3, 1]); // Pressure vs Accel Y

  const [ai, bi] = pair;
  const aName = names[ai];
  const bName = names[bi];
  const r = correlation.matrix[ai][bi];

  const scatter = useMemo(() => {
    const A = correlation.aligned[aName];
    const B = correlation.aligned[bName];
    const idx = strideIndices(A.length, 2600);
    let aMin = Infinity;
    let aMax = -Infinity;
    let bMin = Infinity;
    let bMax = -Infinity;
    for (const i of idx) {
      if (A[i] < aMin) aMin = A[i];
      if (A[i] > aMax) aMax = A[i];
      if (B[i] < bMin) bMin = B[i];
      if (B[i] > bMax) bMax = B[i];
    }
    const x = linearScale(aMin, aMax, SC_PAD, SC - 6);
    const y = linearScale(bMin, bMax, SC - SC_PAD, 6);
    return {
      points: idx.map((i) => ({ x: x(A[i]), y: y(B[i]) })),
      aMin,
      aMax,
      bMin,
      bMax,
    };
  }, [correlation, aName, bName]);

  const strongest = useMemo(() => {
    let best = { i: 0, j: 1, r: 0 };
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        if (Math.abs(correlation.matrix[i][j]) > Math.abs(best.r)) {
          best = { i, j, r: correlation.matrix[i][j] };
        }
      }
    }
    return best;
  }, [correlation, names.length]);

  return (
    <Section
      id="correlations"
      eyebrow="05 / coupling"
      title="Which sensors move together"
      lede={
        <>
          Pearson correlation over{" "}
          <span className="font-mono text-zinc-200">
            {correlation.unionMs.length.toLocaleString("en-US")}
          </span>{" "}
          aligned timestamps. The strongest relationship in this box is{" "}
          <span className="font-mono text-zinc-200">
            {SENSOR_THEME[names[strongest.i]].label} vs {SENSOR_THEME[names[strongest.j]].label}
          </span>{" "}
          at <span className="font-mono text-rose-300">{strongest.r.toFixed(3)}</span>, which is
          real physical coupling rather than noise.
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Panel className="min-w-0">
          <div className="fb-scroll overflow-x-auto">
            <table className="w-full min-w-[520px] border-separate border-spacing-1">
              <thead>
                <tr>
                  <th className="w-[86px]" />
                  {names.map((n) => (
                    <th
                      key={n}
                      scope="col"
                      className="pb-1 font-mono text-[10px] font-normal uppercase tracking-wider text-zinc-500"
                    >
                      {SENSOR_THEME[n].label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {names.map((rowName, i) => (
                  <tr key={rowName}>
                    <th
                      scope="row"
                      className="pr-2 text-right font-mono text-[10px] font-normal uppercase tracking-wider text-zinc-500"
                    >
                      {SENSOR_THEME[rowName].label}
                    </th>
                    {names.map((colName, j) => {
                      const v = correlation.matrix[i][j];
                      const isSelf = i === j;
                      const selected =
                        (i === ai && j === bi) || (i === bi && j === ai);
                      return (
                        <td key={colName} className="p-0">
                          <motion.button
                            onClick={() => !isSelf && setPair([i, j])}
                            disabled={isSelf}
                            aria-label={`${SENSOR_THEME[rowName].label} versus ${SENSOR_THEME[colName].label}, r equals ${v.toFixed(3)}`}
                            className={`flex h-11 w-full items-center justify-center rounded-md border font-mono text-[11px] tabular-nums transition-colors ${
                              selected
                                ? "border-white/60 text-white"
                                : isSelf
                                  ? "border-white/5 text-zinc-600"
                                  : "border-white/8 text-zinc-200 hover:border-white/35"
                            }`}
                            style={{ backgroundColor: isSelf ? "rgba(255,255,255,0.03)" : coolwarm(v) }}
                            whileHover={reduce || isSelf ? undefined : { scale: 1.04 }}
                          >
                            {v.toFixed(3)}
                          </motion.button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex items-center gap-3 font-mono text-[10px] text-zinc-500">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-6 rounded" style={{ backgroundColor: coolwarm(-1) }} />
              -1 inverse
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-6 rounded" style={{ backgroundColor: coolwarm(1) }} />
              +1 direct
            </span>
            <span className="ml-auto">click any cell for its scatter</span>
          </div>
        </Panel>

        <Panel>
          <p className="font-mono text-xs text-white">
            <span style={{ color: SENSOR_THEME[aName].color }}>{SENSOR_THEME[aName].label}</span>
            <span className="mx-1.5 text-zinc-600">vs</span>
            <span style={{ color: SENSOR_THEME[bName].color }}>{SENSOR_THEME[bName].label}</span>
          </p>
          <p className="mt-1 font-mono text-2xl tabular-nums leading-none text-white">
            r = {r.toFixed(3)}
          </p>

          <svg
            viewBox={`0 0 ${SC} ${SC}`}
            className="mt-3 w-full"
            role="img"
            aria-label={`Scatter of ${SENSOR_THEME[aName].label} against ${SENSOR_THEME[bName].label}`}
          >
            <rect
              x={SC_PAD}
              y={6}
              width={SC - 6 - SC_PAD}
              height={SC - SC_PAD - 6}
              fill="rgba(255,255,255,0.02)"
              stroke="rgba(255,255,255,0.08)"
            />
            {scatter.points.map((p, i) => (
              <circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={1.3}
                fill={SENSOR_THEME[aName].color}
                opacity={0.45}
              />
            ))}
            <text x={SC / 2} y={SC - 6} textAnchor="middle" className="fill-zinc-600 font-mono" fontSize={8}>
              {SENSOR_THEME[aName].label} ({SENSOR_THEME[aName].unit})
            </text>
            <text
              x={9}
              y={SC / 2}
              textAnchor="middle"
              transform={`rotate(-90 9 ${SC / 2})`}
              className="fill-zinc-600 font-mono"
              fontSize={8}
            >
              {SENSOR_THEME[bName].label} ({SENSOR_THEME[bName].unit})
            </text>
          </svg>

          <dl className="mt-2 space-y-1 font-mono text-[10px]">
            <div className="flex justify-between">
              <dt className="text-zinc-500">{SENSOR_THEME[aName].label} range</dt>
              <dd className="tabular-nums text-zinc-300">
                {scatter.aMin.toFixed(displayPrecision(aName))} to{" "}
                {scatter.aMax.toFixed(displayPrecision(aName))}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-zinc-500">{SENSOR_THEME[bName].label} range</dt>
              <dd className="tabular-nums text-zinc-300">
                {scatter.bMin.toFixed(displayPrecision(bName))} to{" "}
                {scatter.bMax.toFixed(displayPrecision(bName))}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-zinc-500">points plotted</dt>
              <dd className="tabular-nums text-zinc-300">
                {scatter.points.length.toLocaleString("en-US")} of{" "}
                {correlation.unionMs.length.toLocaleString("en-US")}
              </dd>
            </div>
          </dl>
          <p className="mt-2 border-t border-white/5 pt-2 font-mono text-[9px] leading-relaxed text-zinc-600">
            r uses every aligned row. The scatter is evenly subsampled so the plot stays light.
          </p>
        </Panel>
      </div>
    </Section>
  );
}

export type { SensorName };
