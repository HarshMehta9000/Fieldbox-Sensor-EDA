"use client";

// Element 3: a live port of SensorAnalyzer._find_gaps, read at fleet scale.
//
// Individually a gap is a per sensor quality deduction. Lined up across all five
// sensors they land in the same three windows, which reframes them as the box
// losing contact rather than five sensors independently misbehaving.

import { motion, useReducedMotion } from "framer-motion";
import { WifiOff } from "lucide-react";
import { useMemo, useState } from "react";
import { clockUTC, isoSeconds, SENSOR_THEME, type Gap } from "@/lib/fieldbox";
import { useFieldbox } from "./FieldboxContext";
import { Panel, Section } from "./ui";

const RIBBON_W = 1000;

interface Outage {
  startMs: number;
  endMs: number;
  durationSeconds: number;
  sensors: string[];
}

/** Merge per sensor gaps that overlap in time into fleet level outages. */
function mergeOutages(perSensor: { name: string; gaps: Gap[] }[]): Outage[] {
  const all = perSensor
    .flatMap((s) => s.gaps.map((g) => ({ ...g, name: s.name })))
    .sort((a, b) => a.startMs - b.startMs);

  const out: Outage[] = [];
  for (const g of all) {
    const last = out[out.length - 1];
    if (last && g.startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, g.endMs);
      last.durationSeconds = (last.endMs - last.startMs) / 1000;
      if (!last.sensors.includes(g.name)) last.sensors.push(g.name);
    } else {
      out.push({
        startMs: g.startMs,
        endMs: g.endMs,
        durationSeconds: g.durationSeconds,
        sensors: [g.name],
      });
    }
  }
  return out;
}

export function BlackoutTimeline() {
  const { analysis, gapThresholdSeconds } = useFieldbox();
  const reduce = useReducedMotion();
  const [focus, setFocus] = useState(0);

  const t0 = Math.min(...analysis.sensors.map((s) => s.quality.startMs));
  const t1 = Math.max(...analysis.sensors.map((s) => s.quality.endMs));
  const span = t1 - t0;

  const outages = useMemo(
    () =>
      mergeOutages(
        analysis.sensors.map((s) => ({ name: s.sensor.name, gaps: s.quality.gaps })),
      ),
    [analysis],
  );

  const active = outages[Math.min(focus, Math.max(outages.length - 1, 0))];

  return (
    <Section
      id="blackout"
      eyebrow="04 / uptime"
      title="Three blackouts, all five sensors, same second"
      lede={
        <>
          Each ribbon is one sensor across the full capture. Amber marks where the interval between
          consecutive readings exceeded{" "}
          <span className="font-mono text-zinc-200">{gapThresholdSeconds}s</span>. Select an outage
          to zoom into the raw samples on either side of it.
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <Panel className="min-w-0">
          <div className="space-y-2">
            {analysis.sensors.map(({ sensor, quality }) => {
              const theme = SENSOR_THEME[sensor.name];
              return (
                <div key={sensor.name} className="flex items-center gap-3">
                  <span className="w-[80px] shrink-0 text-right font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    {theme.label}
                  </span>
                  <div className="relative h-5 flex-1 overflow-hidden rounded-md bg-white/[0.04]">
                    {/* covered time */}
                    <div
                      className="absolute inset-y-0 left-0 right-0 opacity-30"
                      style={{ backgroundColor: theme.color }}
                    />
                    {/* outages, widened to a visible minimum */}
                    {quality.gaps.map((g, i) => {
                      const left = ((g.startMs - t0) / span) * 100;
                      const w = Math.max(((g.endMs - g.startMs) / span) * 100, 0.35);
                      return (
                        <motion.button
                          key={i}
                          onClick={() =>
                            setFocus(
                              outages.findIndex(
                                (o) => g.startMs >= o.startMs && g.endMs <= o.endMs,
                              ),
                            )
                          }
                          aria-label={`Outage at ${clockUTC(g.startMs)} lasting ${g.durationSeconds} seconds`}
                          className="absolute inset-y-0 bg-amber-400 hover:bg-amber-300"
                          style={{ left: `${left}%`, width: `${w}%`, minWidth: 3 }}
                          initial={reduce ? undefined : { scaleY: 0 }}
                          whileInView={reduce ? undefined : { scaleY: 1 }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.3, delay: i * 0.08 }}
                        />
                      );
                    })}
                  </div>
                  <span className="w-[54px] shrink-0 font-mono text-[10px] tabular-nums text-zinc-500">
                    {quality.gaps.length} gap{quality.gaps.length === 1 ? "" : "s"}
                  </span>
                </div>
              );
            })}
          </div>

          {/* hour axis */}
          <div className="mt-2 flex items-center gap-3">
            <span className="w-[80px] shrink-0" />
            <div className="relative flex-1">
              <svg viewBox={`0 0 ${RIBBON_W} 14`} preserveAspectRatio="none" className="h-3.5 w-full">
                {Array.from({ length: 13 }, (_, i) => {
                  const frac = i / 12;
                  return (
                    <line
                      key={i}
                      x1={frac * RIBBON_W}
                      x2={frac * RIBBON_W}
                      y1={0}
                      y2={5}
                      stroke="rgba(255,255,255,0.18)"
                      strokeWidth={2}
                    />
                  );
                })}
              </svg>
              <div className="flex justify-between font-mono text-[9px] text-zinc-600">
                {["00", "04", "08", "12", "16", "20", "24"].map((h) => (
                  <span key={h}>{h}</span>
                ))}
              </div>
            </div>
            <span className="w-[54px] shrink-0" />
          </div>

          {/* zoomed detail for the selected outage */}
          {active ? (
            <div className="mt-5 rounded-lg border border-amber-400/25 bg-amber-400/[0.04] p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="flex items-center gap-2 font-mono text-xs text-amber-300">
                  <WifiOff className="h-3.5 w-3.5" aria-hidden />
                  {clockUTC(active.startMs)} to {clockUTC(active.endMs)} UTC
                </p>
                <p className="font-mono text-xs tabular-nums text-amber-200">
                  {active.durationSeconds.toFixed(0)}s dark
                  <span className="ml-2 text-zinc-500">
                    {active.sensors.length} of {analysis.sensors.length} sensors
                  </span>
                </p>
              </div>

              <ZoomWindow startMs={active.startMs} endMs={active.endMs} />

              <p className="mt-2 font-mono text-[10px] text-zinc-500">
                Each dot is one real reading. The hole appears in every row at the same instant,
                which is the signature of the box dropping off, not of a single failing sensor.
              </p>
            </div>
          ) : (
            <p className="mt-5 font-mono text-xs text-emerald-400">
              No gaps exceed {gapThresholdSeconds}s at this threshold.
            </p>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel>
            <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
              fleet uptime
            </p>
            <p className="mt-2 font-mono text-4xl tabular-nums leading-none text-emerald-400">
              {analysis.summary.uptimePercent.toFixed(3)}
              <span className="text-xl text-zinc-600">%</span>
            </p>
            <p className="mt-2 font-mono text-[10px] text-zinc-500">
              {analysis.summary.totalDowntimeSeconds.toFixed(0)}s dark out of{" "}
              {(span / 1000).toFixed(0)}s observed
            </p>
          </Panel>

          <Panel>
            <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
              outages ({outages.length})
            </p>
            <div className="mt-2.5 space-y-1.5">
              {outages.map((o, i) => {
                const sel = o === active;
                return (
                  <button
                    key={o.startMs}
                    onClick={() => setFocus(i)}
                    aria-pressed={sel}
                    className={`block w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      sel
                        ? "border-amber-400/40 bg-amber-400/10"
                        : "border-white/8 bg-black/20 hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-baseline justify-between font-mono text-[11px]">
                      <span className={sel ? "text-amber-200" : "text-zinc-300"}>
                        {clockUTC(o.startMs)}
                      </span>
                      <span className="tabular-nums text-zinc-400">
                        {o.durationSeconds.toFixed(0)}s
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[9px] text-zinc-600">
                      {isoSeconds(o.startMs).slice(0, 10)} / {o.sensors.length} sensors affected
                    </p>
                  </button>
                );
              })}
              {outages.length === 0 ? (
                <p className="font-mono text-[11px] text-zinc-500">none at this threshold</p>
              ) : null}
            </div>
          </Panel>
        </div>
      </div>
    </Section>
  );
}

/** Raw sample dots for every sensor in a padded window around one outage. */
function ZoomWindow({ startMs, endMs }: { startMs: number; endMs: number }) {
  const { analysis } = useFieldbox();
  const pad = Math.max((endMs - startMs) * 0.85, 90_000);
  const from = startMs - pad;
  const to = endMs + pad;
  const span = to - from;

  return (
    <div className="mt-3 space-y-1">
      {analysis.sensors.map(({ sensor }) => {
        const theme = SENSOR_THEME[sensor.name];
        // Only the samples inside the window, found by scanning the sorted times.
        const dots: number[] = [];
        for (let i = 0; i < sensor.times.length; i++) {
          const t = sensor.times[i];
          if (t < from) continue;
          if (t > to) break;
          dots.push(((t - from) / span) * 100);
        }
        return (
          <div key={sensor.name} className="flex items-center gap-2">
            <span className="w-[70px] shrink-0 text-right font-mono text-[9px] text-zinc-500">
              {theme.label}
            </span>
            <div className="relative h-3.5 flex-1 rounded bg-black/40">
              <div
                className="absolute inset-y-0 border-x border-amber-400/40 bg-amber-400/10"
                style={{
                  left: `${((startMs - from) / span) * 100}%`,
                  width: `${((endMs - startMs) / span) * 100}%`,
                }}
              />
              {dots.map((d, i) => (
                <span
                  key={i}
                  className="absolute top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{ left: `${d}%`, backgroundColor: theme.color }}
                />
              ))}
            </div>
          </div>
        );
      })}
      <div className="flex items-center gap-2 pt-0.5">
        <span className="w-[70px] shrink-0" />
        <div className="flex flex-1 justify-between font-mono text-[9px] text-zinc-600">
          <span>{clockUTC(from)}</span>
          <span className="text-amber-400/70">outage</span>
          <span>{clockUTC(to)}</span>
        </div>
      </div>
    </div>
  );
}
