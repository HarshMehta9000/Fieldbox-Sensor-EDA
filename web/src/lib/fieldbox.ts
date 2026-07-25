// Port of the Fieldbox-Sensor-EDA analysis engine to the browser.
//
// Mirrors eda_template.py (SensorAnalyzer) and narrator.py branch for branch,
// including the numeric conventions that differ between them:
//
//   pandas  .std()      -> sample std, ddof = 1   (used for value_stats + jitter)
//   numpy   np.std()    -> population std, ddof = 0 (used ONLY in the z-score branch
//                          of detect_anomalies, matching the repo exactly)
//   numpy   percentile  -> linear interpolation on the sorted array
//
// Nothing here is fabricated or precomputed: every figure the page displays is
// derived from SENSOR_PAYLOAD at runtime.

import { INDEX_ALPHABET, SENSOR_ORDER, SENSOR_PAYLOAD } from "./fieldbox-payload";

export type SensorName = (typeof SENSOR_ORDER)[number];

export type AnomalyMethod = "iqr" | "zscore";

/** config.json defaults, verbatim. */
export const CONFIG = {
  siteId: "field_site_01",
  boxId: "box_0002",
  analysis: {
    anomalyMethod: "iqr" as AnomalyMethod,
    anomalyThreshold: 3.0,
    gapThresholdSeconds: 30,
  },
  qualityWeights: {
    missingValues: 10,
    duplicateTimestamps: 10,
    dataGapsPerGap: 5,
  },
} as const;

export interface Sensor {
  name: SensorName;
  /** Epoch milliseconds, exact to 1ms. */
  times: Float64Array;
  values: Float64Array;
  /** Ascending copy of values, cached so percentiles stay O(1) while sliders move. */
  sorted: Float64Array;
  /** Consecutive interval in seconds, length = n - 1. */
  intervals: Float64Array;
}

// ---------------------------------------------------------------------------
// Decoding
// ---------------------------------------------------------------------------

const B = INDEX_ALPHABET.length;

function alphabetLookup(): Int16Array {
  const table = new Int16Array(128).fill(-1);
  for (let i = 0; i < INDEX_ALPHABET.length; i++) {
    table[INDEX_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
}

function unpackIndices(body: string, width: number, table: Float64Array): Float64Array {
  const lookup = alphabetLookup();
  const count = body.length / width;
  const out = new Float64Array(count);
  if (width === 1) {
    for (let i = 0; i < count; i++) {
      out[i] = table[lookup[body.charCodeAt(i)]];
    }
  } else {
    for (let i = 0; i < count; i++) {
      const hi = lookup[body.charCodeAt(i * 2)];
      const lo = lookup[body.charCodeAt(i * 2 + 1)];
      out[i] = table[hi * B + lo];
    }
  }
  return out;
}

let cachedSensors: Sensor[] | null = null;

export function loadSensors(): Sensor[] {
  if (cachedSensors) return cachedSensors;

  const chunks = SENSOR_PAYLOAD.split("|");
  const sensors: Sensor[] = chunks.map((chunk, sensorIdx) => {
    const f = chunk.split(":");
    const valueWidth = Number(f[0]);
    const uniqueValues = Float64Array.from(f[1].split(",").map(Number));
    const deltaWidth = Number(f[2]);
    const uniqueDeltas = Float64Array.from(f[3].split(",").map(Number));
    const t0 = Number(f[4]);

    const deltas = unpackIndices(f[5], deltaWidth, uniqueDeltas);
    const values = unpackIndices(f[6], valueWidth, uniqueValues);

    const times = new Float64Array(deltas.length);
    let acc = t0;
    for (let i = 0; i < deltas.length; i++) {
      acc = i === 0 ? t0 : acc + deltas[i];
      times[i] = acc;
    }

    const intervals = new Float64Array(Math.max(times.length - 1, 0));
    for (let i = 1; i < times.length; i++) {
      intervals[i - 1] = (times[i] - times[i - 1]) / 1000;
    }

    const sorted = values.slice();
    sorted.sort();

    return {
      name: SENSOR_ORDER[sensorIdx],
      times,
      values,
      sorted,
      intervals,
    };
  });

  cachedSensors = sensors;
  return sensors;
}

// ---------------------------------------------------------------------------
// Statistics, matching pandas / numpy conventions
// ---------------------------------------------------------------------------

export function mean(xs: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < xs.length; i++) s += xs[i];
  return s / xs.length;
}

/** pandas Series.std(): sample standard deviation, ddof = 1. */
export function stdSample(xs: ArrayLike<number>): number {
  const n = xs.length;
  if (n < 2) return NaN;
  const mu = mean(xs);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const d = xs[i] - mu;
    acc += d * d;
  }
  return Math.sqrt(acc / (n - 1));
}

/** numpy.std(): population standard deviation, ddof = 0. */
export function stdPopulation(xs: ArrayLike<number>): number {
  const n = xs.length;
  const mu = mean(xs);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const d = xs[i] - mu;
    acc += d * d;
  }
  return Math.sqrt(acc / n);
}

/** Median of an already-ascending array. Even length averages the two centres. */
export function medianSorted(sorted: ArrayLike<number>): number {
  const n = sorted.length;
  if (n === 0) return NaN;
  return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
}

export function median(xs: ArrayLike<number>): number {
  const copy = Float64Array.from(xs as ArrayLike<number>);
  copy.sort();
  return medianSorted(copy);
}

/** numpy.percentile default: linear interpolation between ranks. */
export function percentile(sorted: ArrayLike<number>, q: number): number {
  const n = sorted.length;
  if (n === 0) return NaN;
  const pos = (q / 100) * (n - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(lo + 1, n - 1);
  const frac = pos - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

// ---------------------------------------------------------------------------
// Gaps, quality, anomalies
// ---------------------------------------------------------------------------

export interface Gap {
  startMs: number;
  endMs: number;
  durationSeconds: number;
}

/** Port of SensorAnalyzer._find_gaps: consecutive delta strictly above threshold. */
export function findGaps(sensor: Sensor, thresholdSeconds: number): Gap[] {
  const gaps: Gap[] = [];
  const { times, intervals } = sensor;
  for (let i = 0; i < intervals.length; i++) {
    if (intervals[i] > thresholdSeconds) {
      gaps.push({
        startMs: times[i],
        endMs: times[i + 1],
        durationSeconds: Math.round(intervals[i] * 10) / 10,
      });
    }
  }
  return gaps;
}

export interface ValueStats {
  mean: number;
  std: number;
  min: number;
  max: number;
  median: number;
  q1: number;
  q3: number;
  iqr: number;
  /** Coefficient of variation as a percentage, as narrator.py computes it. */
  cvPercent: number;
}

export function valueStats(sensor: Sensor): ValueStats {
  const { sorted, values } = sensor;
  const q1 = percentile(sorted, 25);
  const q3 = percentile(sorted, 75);
  const mu = mean(values);
  const sd = stdSample(values);
  return {
    mean: mu,
    std: sd,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    median: medianSorted(sorted),
    q1,
    q3,
    iqr: q3 - q1,
    cvPercent: mu !== 0 ? (sd / Math.abs(mu)) * 100 : 0,
  };
}

export interface SamplingStats {
  meanIntervalSeconds: number;
  medianIntervalSeconds: number;
  stdIntervalSeconds: number;
  minIntervalSeconds: number;
  maxIntervalSeconds: number;
}

export function samplingStats(sensor: Sensor): SamplingStats {
  const { intervals } = sensor;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < intervals.length; i++) {
    if (intervals[i] < min) min = intervals[i];
    if (intervals[i] > max) max = intervals[i];
  }
  return {
    meanIntervalSeconds: mean(intervals),
    medianIntervalSeconds: median(intervals),
    stdIntervalSeconds: stdSample(intervals),
    minIntervalSeconds: min,
    maxIntervalSeconds: max,
  };
}

export interface AnomalyResult {
  method: AnomalyMethod;
  threshold: number;
  indices: number[];
  count: number;
  percentage: number;
  fenceLow: number;
  fenceHigh: number;
}

/**
 * Port of SensorAnalyzer.detect_anomalies.
 *
 * IQR:    value < q1 - k*iqr  or  value > q3 + k*iqr
 * zscore: |value - mean| / populationStd > k   (np.std, ddof = 0, as in the repo)
 */
export function detectAnomalies(
  sensor: Sensor,
  method: AnomalyMethod,
  threshold: number,
): AnomalyResult {
  const { values, sorted } = sensor;
  let fenceLow: number;
  let fenceHigh: number;

  if (method === "iqr") {
    const q1 = percentile(sorted, 25);
    const q3 = percentile(sorted, 75);
    const iqr = q3 - q1;
    fenceLow = q1 - threshold * iqr;
    fenceHigh = q3 + threshold * iqr;
  } else {
    const mu = mean(values);
    const sigma = stdPopulation(values);
    fenceLow = mu - threshold * sigma;
    fenceHigh = mu + threshold * sigma;
  }

  const indices: number[] = [];
  for (let i = 0; i < values.length; i++) {
    if (values[i] < fenceLow || values[i] > fenceHigh) indices.push(i);
  }

  return {
    method,
    threshold,
    indices,
    count: indices.length,
    percentage: (indices.length / values.length) * 100,
    fenceLow,
    fenceHigh,
  };
}

export interface QualityWeights {
  missingValues: number;
  duplicateTimestamps: number;
  dataGapsPerGap: number;
}

export interface QualityResult {
  totalRecords: number;
  missingValues: number;
  duplicateTimestamps: number;
  durationHours: number;
  startMs: number;
  endMs: number;
  gaps: Gap[];
  score: number;
  /** Itemised deductions, so the UI can show how the score was built. */
  deductions: { label: string; points: number }[];
}

/**
 * Port of SensorAnalyzer.check_quality's scoring:
 *   score = 100 - w.missing(if any) - w.dupes(if any) - w.perGap * gapCount, floored at 0
 */
export function checkQuality(
  sensor: Sensor,
  gapThresholdSeconds: number,
  weights: QualityWeights,
): QualityResult {
  const { times, values } = sensor;
  const gaps = findGaps(sensor, gapThresholdSeconds);

  let missing = 0;
  for (let i = 0; i < values.length; i++) if (Number.isNaN(values[i])) missing++;

  const seen = new Set<number>();
  let dupes = 0;
  for (let i = 0; i < times.length; i++) {
    if (seen.has(times[i])) dupes++;
    else seen.add(times[i]);
  }

  const deductions: { label: string; points: number }[] = [];
  let score = 100;
  if (missing > 0) {
    score -= weights.missingValues;
    deductions.push({ label: `${missing} missing values`, points: weights.missingValues });
  }
  if (dupes > 0) {
    score -= weights.duplicateTimestamps;
    deductions.push({
      label: `${dupes} duplicate timestamps`,
      points: weights.duplicateTimestamps,
    });
  }
  if (gaps.length > 0) {
    const pts = weights.dataGapsPerGap * gaps.length;
    score -= pts;
    deductions.push({
      label: `${gaps.length} data gap${gaps.length === 1 ? "" : "s"} above ${gapThresholdSeconds}s`,
      points: pts,
    });
  }
  score = Math.max(score, 0);

  return {
    totalRecords: values.length,
    missingValues: missing,
    duplicateTimestamps: dupes,
    durationHours: (times[times.length - 1] - times[0]) / 3_600_000,
    startMs: times[0],
    endMs: times[times.length - 1],
    gaps,
    score,
    deductions,
  };
}

// ---------------------------------------------------------------------------
// Correlations: port of _plot_correlations, including the nearest reindex
// ---------------------------------------------------------------------------

export interface CorrelationData {
  /** Sorted union of every sensor timestamp, 12,349 entries for this dataset. */
  unionMs: Float64Array;
  /** Each sensor reindexed onto unionMs with method="nearest". */
  aligned: Record<SensorName, Float64Array>;
  matrix: number[][];
}

export function pearson(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = a.length;
  const ma = mean(a);
  const mb = mean(b);
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const xa = a[i] - ma;
    const xb = b[i] - mb;
    num += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  const denom = Math.sqrt(da) * Math.sqrt(db);
  return denom === 0 ? NaN : num / denom;
}

/** Index of the value in `times` nearest to `t`, ties going to the later sample. */
function nearestIndex(times: Float64Array, t: number): number {
  let lo = 0;
  let hi = times.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  if (lo === 0) return 0;
  if (lo >= times.length) return times.length - 1;
  return Math.abs(times[lo] - t) <= Math.abs(t - times[lo - 1]) ? lo : lo - 1;
}

let cachedCorrelation: CorrelationData | null = null;

export function correlationData(): CorrelationData {
  if (cachedCorrelation) return cachedCorrelation;

  const sensors = loadSensors();
  const union = new Set<number>();
  for (const s of sensors) {
    for (let i = 0; i < s.times.length; i++) union.add(s.times[i]);
  }
  const unionMs = Float64Array.from(union);
  unionMs.sort();

  const aligned = {} as Record<SensorName, Float64Array>;
  for (const s of sensors) {
    const col = new Float64Array(unionMs.length);
    for (let i = 0; i < unionMs.length; i++) {
      col[i] = s.values[nearestIndex(s.times, unionMs[i])];
    }
    aligned[s.name] = col;
  }

  const matrix = sensors.map((a) => sensors.map((b) => pearson(aligned[a.name], aligned[b.name])));

  cachedCorrelation = { unionMs, aligned, matrix };
  return cachedCorrelation;
}

// ---------------------------------------------------------------------------
// Full analysis
// ---------------------------------------------------------------------------

export interface AnalysisParams {
  method: AnomalyMethod;
  threshold: number;
  gapThresholdSeconds: number;
  weights: QualityWeights;
}

export interface SensorAnalysis {
  sensor: Sensor;
  quality: QualityResult;
  anomalies: AnomalyResult;
  stats: ValueStats;
  sampling: SamplingStats;
  narrative: string;
}

export interface Analysis {
  params: AnalysisParams;
  sensors: SensorAnalysis[];
  summary: {
    totalSensors: number;
    totalRecords: number;
    dataQualityAvg: number;
    totalAnomalies: number;
    sensorsWithAnomalies: number;
    /** Downtime and uptime derived from the gaps the current threshold finds. */
    totalDowntimeSeconds: number;
    uptimePercent: number;
  };
  assessment: string;
}

export function analyze(params: AnalysisParams): Analysis {
  const sensors = loadSensors();

  const perSensor = sensors.map((sensor) => {
    const quality = checkQuality(sensor, params.gapThresholdSeconds, params.weights);
    const anomalies = detectAnomalies(sensor, params.method, params.threshold);
    const stats = valueStats(sensor);
    const sampling = samplingStats(sensor);
    return {
      sensor,
      quality,
      anomalies,
      stats,
      sampling,
      narrative: narrateSensor(sensor.name, quality, anomalies, stats, sampling),
    };
  });

  const totalRecords = perSensor.reduce((a, s) => a + s.quality.totalRecords, 0);
  const dataQualityAvg = mean(perSensor.map((s) => s.quality.score));
  const totalAnomalies = perSensor.reduce((a, s) => a + s.anomalies.count, 0);

  // Downtime is measured on the widest span any sensor covers, using the union of
  // gap windows so simultaneous outages are not double counted.
  const windows = perSensor.flatMap((s) => s.quality.gaps.map((g) => [g.startMs, g.endMs]));
  windows.sort((a, b) => a[0] - b[0]);
  let downtimeMs = 0;
  let curStart = -Infinity;
  let curEnd = -Infinity;
  for (const [s, e] of windows) {
    if (s > curEnd) {
      if (curEnd > curStart) downtimeMs += curEnd - curStart;
      curStart = s;
      curEnd = e;
    } else if (e > curEnd) {
      curEnd = e;
    }
  }
  if (curEnd > curStart) downtimeMs += curEnd - curStart;

  const spanMs = Math.max(...perSensor.map((s) => s.quality.endMs - s.quality.startMs));
  const uptimePercent = spanMs > 0 ? ((spanMs - downtimeMs) / spanMs) * 100 : 100;

  const summary = {
    totalSensors: perSensor.length,
    totalRecords,
    dataQualityAvg,
    totalAnomalies,
    sensorsWithAnomalies: perSensor.filter((s) => s.anomalies.count > 0).length,
    totalDowntimeSeconds: downtimeMs / 1000,
    uptimePercent,
  };

  return {
    params,
    sensors: perSensor,
    summary,
    assessment: overallAssessment(perSensor, summary),
  };
}

// ---------------------------------------------------------------------------
// The narrator: a branch for branch port of narrator.py
// ---------------------------------------------------------------------------

export function narrateSensor(
  name: string,
  quality: QualityResult,
  anomalies: AnomalyResult,
  stats: ValueStats,
  sampling: SamplingStats,
): string {
  const lines: string[] = [];
  const cv = stats.cvPercent;

  let behavior: string;
  if (cv < 1) behavior = "extremely stable with near-zero variance";
  else if (cv < 5) behavior = "relatively stable with minor fluctuations";
  else if (cv < 20) behavior = "moderately variable";
  else behavior = "highly variable with wide swings";

  lines.push(
    `**${name}** recorded ${quality.totalRecords.toLocaleString("en-US")} data points over ` +
      `${quality.durationHours.toFixed(1)} hours. The signal is ${behavior}, ` +
      `ranging from ${stats.min.toFixed(4)} to ${stats.max.toFixed(4)} ` +
      `(mean ${stats.mean.toFixed(4)}, std ${stats.std.toFixed(4)}).`,
  );

  const jitter = sampling.stdIntervalSeconds;
  const meanInt = sampling.meanIntervalSeconds;
  if (!Number.isNaN(jitter)) {
    if (jitter < 1) {
      lines.push(
        `Sampling is highly regular at ~${meanInt.toFixed(1)}s intervals with negligible jitter.`,
      );
    } else if (jitter < meanInt * 0.1) {
      lines.push(`Sampling averages ${meanInt.toFixed(1)}s with minor jitter (${jitter.toFixed(1)}s std).`);
    } else {
      lines.push(
        `Sampling is irregular, mean interval ${meanInt.toFixed(1)}s but jitter is high ` +
          `(${jitter.toFixed(1)}s std), which may indicate connectivity or buffering issues.`,
      );
    }
  }

  const score = quality.score;
  if (score >= 95) {
    lines.push(`Data quality is excellent (${score}/100).`);
  } else if (score >= 80) {
    const concerns: string[] = [];
    if (quality.missingValues > 0) concerns.push(`${quality.missingValues} missing values`);
    if (quality.duplicateTimestamps > 0)
      concerns.push(`${quality.duplicateTimestamps} duplicate timestamps`);
    if (quality.gaps.length > 0) concerns.push(`${quality.gaps.length} data gap(s)`);
    lines.push(`Data quality is good (${score}/100) with minor issues: ${concerns.join(", ")}.`);
  } else {
    lines.push(
      `Data quality needs attention (${score}/100). Found ${quality.missingValues} missing values, ` +
        `${quality.duplicateTimestamps} duplicates, and ${quality.gaps.length} gap(s).`,
    );
  }

  if (quality.gaps.length > 0) {
    const longest = quality.gaps.reduce((a, b) => (b.durationSeconds > a.durationSeconds ? b : a));
    lines.push(
      `The longest data gap spans ${(longest.durationSeconds / 60).toFixed(1)} minutes ` +
        `(from ${isoSeconds(longest.startMs)} to ${isoSeconds(longest.endMs)}).`,
    );
  }

  if (anomalies.count === 0) {
    lines.push("No anomalies were detected in this sensor.");
  } else if (anomalies.percentage < 1) {
    lines.push(
      `${anomalies.count} anomalies flagged (${anomalies.percentage.toFixed(2)}% of readings), ` +
        `a small number that likely represents isolated spikes rather than a systemic issue.`,
    );
  } else {
    lines.push(
      `${anomalies.count} anomalies detected (${anomalies.percentage.toFixed(2)}% of readings). ` +
        `This is elevated and warrants investigation, check for environmental disturbances ` +
        `or sensor calibration drift.`,
    );
  }

  return lines.join(" ");
}

/** Port of narrator.py's Overall Assessment block. */
export function overallAssessment(
  perSensor: SensorAnalysis[],
  summary: { dataQualityAvg: number; totalAnomalies: number },
): string {
  if (summary.dataQualityAvg >= 90 && summary.totalAnomalies === 0) {
    return "All sensors are operating within normal parameters. No immediate action required.";
  }
  if (summary.dataQualityAvg >= 80) {
    const bad = perSensor.filter((s) => s.quality.score < 80).map((s) => s.sensor.name);
    let out = "Most sensors are healthy. ";
    if (bad.length) out += `Sensors needing attention: ${bad.join(", ")}. `;
    if (summary.totalAnomalies > 0) {
      out +=
        `A total of ${summary.totalAnomalies} anomalies were flagged, ` +
        `review the anomaly plots to determine if intervention is needed.`;
    }
    return out.trim();
  }
  return (
    `Data quality is below acceptable thresholds (avg ${summary.dataQualityAvg.toFixed(1)}/100). ` +
    `Recommend checking sensor connectivity, power supply, and calibration.`
  );
}

// ---------------------------------------------------------------------------
// Presentation helpers
// ---------------------------------------------------------------------------

/** UTC "YYYY-MM-DDTHH:MM:SS", matching the repo's isoformat()[:19] slicing. */
export function isoSeconds(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19);
}

export function clockUTC(ms: number): string {
  return new Date(ms).toISOString().slice(11, 19);
}

export interface SensorTheme {
  label: string;
  unit: string;
  color: string;
  /** Tailwind-ready rgb triple for arbitrary opacity use. */
  rgb: string;
}

/**
 * One fixed hue per sensor, reused in every chart so a colour always means the
 * same sensor. Units come from the sensor semantics in the repo's config mapping.
 */
export const SENSOR_THEME: Record<SensorName, SensorTheme> = {
  Acceleration_X: { label: "Accel X", unit: "g", color: "#38bdf8", rgb: "56 189 248" },
  Acceleration_Y: { label: "Accel Y", unit: "g", color: "#a78bfa", rgb: "167 139 250" },
  Gas: { label: "Gas", unit: "ratio", color: "#34d399", rgb: "52 211 153" },
  Pressure: { label: "Pressure", unit: "psi", color: "#fbbf24", rgb: "251 191 36" },
  Temperature: { label: "Temperature", unit: "°F", color: "#fb7185", rgb: "251 113 133" },
};

export function scoreTone(score: number): "ok" | "warn" | "fail" {
  if (score >= 90) return "ok";
  if (score >= 70) return "warn";
  return "fail";
}

/** Decimal places that suit each sensor's actual dynamic range. */
export function displayPrecision(name: SensorName): number {
  return name === "Pressure" || name === "Temperature" ? 3 : 4;
}
