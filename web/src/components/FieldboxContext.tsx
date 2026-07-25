"use client";

// One analysis state shared by every interactive section. Because all five
// elements read from the same params, changing a threshold in the anomaly lab
// visibly rewrites the narrator's prose, exactly as the Python pipeline would on
// the next run.

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import {
  analyze,
  CONFIG,
  correlationData,
  loadSensors,
  type Analysis,
  type AnomalyMethod,
  type CorrelationData,
  type QualityWeights,
  type SensorName,
} from "@/lib/fieldbox";

interface FieldboxState {
  method: AnomalyMethod;
  threshold: number;
  gapThresholdSeconds: number;
  weights: QualityWeights;
  selected: SensorName;
  analysis: Analysis;
  correlation: CorrelationData;
  /** True while any control sits away from the repo's config.json defaults. */
  modified: boolean;
  setMethod: (m: AnomalyMethod) => void;
  setThreshold: (t: number) => void;
  setGapThreshold: (s: number) => void;
  setWeights: (w: QualityWeights) => void;
  setSelected: (s: SensorName) => void;
  reset: () => void;
}

const DEFAULT_WEIGHTS: QualityWeights = { ...CONFIG.qualityWeights };

const Ctx = createContext<FieldboxState | null>(null);

export function FieldboxProvider({ children }: { children: ReactNode }) {
  const [method, setMethod] = useState<AnomalyMethod>(CONFIG.analysis.anomalyMethod);
  const [threshold, setThreshold] = useState<number>(CONFIG.analysis.anomalyThreshold);
  const [gapThresholdSeconds, setGapThreshold] = useState<number>(
    CONFIG.analysis.gapThresholdSeconds,
  );
  const [weights, setWeights] = useState<QualityWeights>(DEFAULT_WEIGHTS);
  const [selected, setSelected] = useState<SensorName>("Temperature");

  // Decoding and the correlation reindex are threshold independent, so they run
  // once for the life of the page.
  useMemo(() => loadSensors(), []);
  const correlation = useMemo(() => correlationData(), []);

  const analysis = useMemo(
    () => analyze({ method, threshold, gapThresholdSeconds, weights }),
    [method, threshold, gapThresholdSeconds, weights],
  );

  const modified =
    method !== CONFIG.analysis.anomalyMethod ||
    threshold !== CONFIG.analysis.anomalyThreshold ||
    gapThresholdSeconds !== CONFIG.analysis.gapThresholdSeconds ||
    weights.missingValues !== DEFAULT_WEIGHTS.missingValues ||
    weights.duplicateTimestamps !== DEFAULT_WEIGHTS.duplicateTimestamps ||
    weights.dataGapsPerGap !== DEFAULT_WEIGHTS.dataGapsPerGap;

  const value: FieldboxState = {
    method,
    threshold,
    gapThresholdSeconds,
    weights,
    selected,
    analysis,
    correlation,
    modified,
    setMethod,
    setThreshold,
    setGapThreshold,
    setWeights,
    setSelected,
    reset: () => {
      setMethod(CONFIG.analysis.anomalyMethod);
      setThreshold(CONFIG.analysis.anomalyThreshold);
      setGapThreshold(CONFIG.analysis.gapThresholdSeconds);
      setWeights(DEFAULT_WEIGHTS);
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFieldbox(): FieldboxState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFieldbox must be used inside FieldboxProvider");
  return v;
}
