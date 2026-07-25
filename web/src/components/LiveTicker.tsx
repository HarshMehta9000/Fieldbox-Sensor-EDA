"use client";

// The global "live" layer. It replays the real 24 hour capture in chronological
// order, merged across all five sensors, at roughly 200x speed. Every line is an
// actual reading at its actual UTC timestamp: nothing is synthesised. Anomaly
// flags come from the same detector the rest of the page uses, so changing the
// threshold changes what the ticker calls out.

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, PauseCircle, PlayCircle, Radio, WifiOff } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { clockUTC, displayPrecision, SENSOR_THEME, type SensorName } from "@/lib/fieldbox";
import { useFieldbox } from "./FieldboxContext";

interface Event {
  key: number;
  kind: "reading" | "anomaly" | "gap";
  sensor: SensorName;
  timeMs: number;
  value: number;
  gapSeconds?: number;
}

const TICK_MS = 620;
const STRIDE = 107; // merged readings advanced per tick, ~24h in about 4 minutes

export function LiveTicker() {
  const { analysis, gapThresholdSeconds } = useFieldbox();
  const reduce = useReducedMotion();
  const [playing, setPlaying] = useState(true);
  const [events, setEvents] = useState<Event[]>([]);
  const [clock, setClock] = useState<number | null>(null);
  const cursor = useRef(0);
  const keyRef = useRef(0);

  // Chronologically merged view of every reading, as (sensorIndex, readingIndex).
  const merged = useMemo(() => {
    const sensors = analysis.sensors.map((s) => s.sensor);
    const total = sensors.reduce((a, s) => a + s.times.length, 0);
    const sIdx = new Uint8Array(total);
    const rIdx = new Int32Array(total);
    const pointers = new Int32Array(sensors.length);
    for (let out = 0; out < total; out++) {
      let best = -1;
      let bestT = Infinity;
      for (let s = 0; s < sensors.length; s++) {
        const p = pointers[s];
        if (p < sensors[s].times.length && sensors[s].times[p] < bestT) {
          bestT = sensors[s].times[p];
          best = s;
        }
      }
      sIdx[out] = best;
      rIdx[out] = pointers[best];
      pointers[best]++;
    }
    return { sIdx, rIdx, total };
  }, [analysis]);

  const anomalySets = useMemo(
    () => analysis.sensors.map((s) => new Set(s.anomalies.indices)),
    [analysis],
  );

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const { sIdx, rIdx, total } = merged;
      const at = cursor.current % total;
      const s = sIdx[at];
      const r = rIdx[at];
      const entry = analysis.sensors[s];
      const timeMs = entry.sensor.times[r];
      const value = entry.sensor.values[r];

      const isAnomaly = anomalySets[s].has(r);
      // A gap is announced when this reading sits on the far side of one.
      const prevT = r > 0 ? entry.sensor.times[r - 1] : timeMs;
      const gapSec = (timeMs - prevT) / 1000;
      const isGap = gapSec > gapThresholdSeconds;

      keyRef.current += 1;
      const next: Event = {
        key: keyRef.current,
        kind: isGap ? "gap" : isAnomaly ? "anomaly" : "reading",
        sensor: entry.sensor.name,
        timeMs,
        value,
        gapSeconds: isGap ? gapSec : undefined,
      };

      setClock(timeMs);
      setEvents((prev) => [next, ...prev].slice(0, 5));
      cursor.current = (at + STRIDE) % total;
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [playing, merged, analysis, anomalySets, gapThresholdSeconds]);

  return (
    <div className="overflow-hidden rounded-xl border border-white/8 bg-black/30">
      <div className="relative flex items-center gap-3 border-b border-white/8 px-4 py-2">
        {/* ambient sweep, purely decorative */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-40">
          <div className="fb-sweep h-full w-1/3 bg-gradient-to-r from-transparent via-cyan-400/12 to-transparent" />
        </div>
        <Radio className="h-3.5 w-3.5 shrink-0 text-cyan-400" aria-hidden />
        <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
          Replay
          <span className="ml-2 text-zinc-600">200x</span>
        </p>
        <p className="ml-auto font-mono text-xs tabular-nums text-zinc-300">
          {clock === null ? "--:--:--" : clockUTC(clock)}
          <span className="ml-1 text-zinc-600">UTC</span>
        </p>
        <button
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? "Pause replay" : "Resume replay"}
          className="shrink-0 text-zinc-500 transition-colors hover:text-white"
        >
          {playing ? (
            <PauseCircle className="h-4 w-4" aria-hidden />
          ) : (
            <PlayCircle className="h-4 w-4" aria-hidden />
          )}
        </button>
      </div>

      <div className="h-[140px] px-2 py-1.5">
        <AnimatePresence initial={false}>
          {events.map((e, i) => {
            const theme = SENSOR_THEME[e.sensor];
            return (
              <motion.div
                key={e.key}
                layout={!reduce}
                initial={reduce ? undefined : { opacity: 0, x: -8 }}
                animate={{ opacity: 1 - i * 0.16, x: 0 }}
                exit={reduce ? undefined : { opacity: 0 }}
                transition={{ duration: 0.24 }}
                className="flex items-center gap-2.5 px-2 py-[3px] font-mono text-[11px]"
              >
                <span className="tabular-nums text-zinc-600">{clockUTC(e.timeMs)}</span>
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: theme.color }}
                  aria-hidden
                />
                <span className="w-[74px] shrink-0 truncate text-zinc-400">{theme.label}</span>
                <span className="tabular-nums text-zinc-200">
                  {e.value.toFixed(displayPrecision(e.sensor))}
                  <span className="ml-1 text-zinc-600">{theme.unit}</span>
                </span>
                {e.kind === "anomaly" ? (
                  <span className="ml-auto flex items-center gap-1 text-rose-400">
                    <AlertTriangle className="h-3 w-3" aria-hidden />
                    outside fence
                  </span>
                ) : null}
                {e.kind === "gap" ? (
                  <span className="ml-auto flex items-center gap-1 text-amber-400">
                    <WifiOff className="h-3 w-3" aria-hidden />
                    signal lost {e.gapSeconds?.toFixed(0)}s
                  </span>
                ) : null}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
