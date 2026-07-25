// Rendering helpers. Charts are inline SVG so they stay crisp, themeable, and
// free of any charting dependency.
//
// 8,542 points per sensor is more than a ~900px wide chart can resolve, so series
// are reduced to a per-column min/max envelope. That preserves every spike
// (including the 21.50 temperature dropouts, which a naive stride would skip)
// while keeping the path short enough to animate smoothly.

export interface Envelope {
  /** x pixel position per column. */
  x: number[];
  min: number[];
  max: number[];
  /** Column index -> whether any sample landed in it. */
  filled: boolean[];
}

export function buildEnvelope(
  times: Float64Array,
  values: Float64Array,
  columns: number,
  tStart: number,
  tEnd: number,
): Envelope {
  const span = tEnd - tStart || 1;
  const min = new Array<number>(columns).fill(Number.POSITIVE_INFINITY);
  const max = new Array<number>(columns).fill(Number.NEGATIVE_INFINITY);
  const filled = new Array<boolean>(columns).fill(false);

  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    if (t < tStart || t > tEnd) continue;
    let col = Math.floor(((t - tStart) / span) * columns);
    if (col < 0) col = 0;
    if (col >= columns) col = columns - 1;
    const v = values[i];
    if (v < min[col]) min[col] = v;
    if (v > max[col]) max[col] = v;
    filled[col] = true;
  }

  const x = new Array<number>(columns);
  for (let c = 0; c < columns; c++) x[c] = c;

  return { x, min, max, filled };
}

export interface Scale {
  (v: number): number;
}

export function linearScale(d0: number, d1: number, r0: number, r1: number): Scale {
  const dspan = d1 - d0 || 1;
  return (v: number) => r0 + ((v - d0) / dspan) * (r1 - r0);
}

/**
 * Envelope as a closed band path (max forward, min backward). Splits on empty
 * columns so data gaps render as real breaks rather than interpolated lines.
 */
export function envelopeBandPath(
  env: Envelope,
  width: number,
  yScale: Scale,
): string {
  const cols = env.min.length;
  const xAt = (c: number) => (c / Math.max(cols - 1, 1)) * width;
  const segments: number[][] = [];
  let current: number[] = [];
  for (let c = 0; c < cols; c++) {
    if (env.filled[c]) current.push(c);
    else if (current.length) {
      segments.push(current);
      current = [];
    }
  }
  if (current.length) segments.push(current);

  return segments
    .map((seg) => {
      const top = seg.map((c) => `${xAt(c).toFixed(2)},${yScale(env.max[c]).toFixed(2)}`);
      const bottom = seg
        .slice()
        .reverse()
        .map((c) => `${xAt(c).toFixed(2)},${yScale(env.min[c]).toFixed(2)}`);
      return `M${top.join("L")}L${bottom.join("L")}Z`;
    })
    .join(" ");
}

/** Mid-line through the envelope, split on gaps the same way. */
export function envelopeLinePath(env: Envelope, width: number, yScale: Scale): string {
  const cols = env.min.length;
  const xAt = (c: number) => (c / Math.max(cols - 1, 1)) * width;
  let d = "";
  let pen = false;
  for (let c = 0; c < cols; c++) {
    if (!env.filled[c]) {
      pen = false;
      continue;
    }
    const mid = (env.min[c] + env.max[c]) / 2;
    const cmd = pen ? "L" : "M";
    d += `${cmd}${xAt(c).toFixed(2)},${yScale(mid).toFixed(2)}`;
    pen = true;
  }
  return d;
}

/** Nice-ish rounded tick values for an axis, at most `count` of them. */
export function ticks(lo: number, hi: number, count = 4): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo === hi) return [lo];
  const raw = (hi - lo) / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm >= 5 ? 5 : norm >= 2 ? 2 : 1) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(v);
  return out;
}

/** Histogram of values into `bins` buckets, for distribution strips. */
export function histogram(sorted: Float64Array, bins: number): { counts: number[]; lo: number; hi: number } {
  const lo = sorted[0];
  const hi = sorted[sorted.length - 1];
  const span = hi - lo || 1;
  const counts = new Array<number>(bins).fill(0);
  for (let i = 0; i < sorted.length; i++) {
    let b = Math.floor(((sorted[i] - lo) / span) * bins);
    if (b < 0) b = 0;
    if (b >= bins) b = bins - 1;
    counts[b]++;
  }
  return { counts, lo, hi };
}

/** Evenly sampled subset of indices, used for scatter plots that must stay light. */
export function strideIndices(n: number, target: number): number[] {
  if (n <= target) return Array.from({ length: n }, (_, i) => i);
  const step = n / target;
  const out: number[] = [];
  for (let i = 0; i < target; i++) out.push(Math.floor(i * step));
  return out;
}
