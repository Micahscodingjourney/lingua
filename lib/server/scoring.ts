/**
 * Trace scoring.
 *
 * Primary path: Hanzi Writer's quiz mode reports mistakes per stroke, and the
 * client sends `mistakesPerStroke`. The server recomputes the score from that
 * array (never trusts a client-sent score).
 *
 * Fallback path: `scoreStroke` implements the spec's own per-stroke check
 * (direction, resampled shape, order) for when Hanzi Writer falls short or the
 * server needs to verify raw points. Coordinates are in the stroke data's
 * space (Hanzi Writer uses 0..1024).
 */

export type TraceGrade = "clean" | "pass" | "repeat";

export const PASS_THRESHOLD = 70;
/** Misses on one stroke before the expected stroke is shown as a hint. */
export const HINT_AFTER_MISSES = 2;

export interface TraceResult {
  score: number; // 0..100
  grade: TraceGrade;
  strokesClean: number;
  totalStrokes: number;
  hintsShown: number;
}

/** Character score = strokes right first try / total strokes. */
export function scoreTrace(mistakesPerStroke: number[]): TraceResult {
  const total = mistakesPerStroke.length;
  if (total === 0) throw new Error("mistakesPerStroke must have one entry per stroke");
  if (!mistakesPerStroke.every((m) => Number.isInteger(m) && m >= 0)) throw new Error("mistakesPerStroke entries must be non-negative integers");
  const clean = mistakesPerStroke.filter((m) => m === 0).length;
  const score = Math.round((clean / total) * 100);
  return {
    score,
    // Exact, so a rounded 100 with a miss can't grade clean.
    grade: clean === total ? "clean" : gradeFromScore(Math.min(score, 99)),
    strokesClean: clean,
    totalStrokes: total,
    hintsShown: mistakesPerStroke.filter((m) => m >= HINT_AFTER_MISSES).length,
  };
}

export function gradeFromScore(score: number): TraceGrade {
  if (score >= 100) return "clean";
  if (score >= PASS_THRESHOLD) return "pass";
  return "repeat";
}

// ---------- Fallback geometric scorer ----------

export type Point = { x: number; y: number };

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function length(points: Point[]): number {
  let l = 0;
  for (let i = 1; i < points.length; i++) l += dist(points[i - 1], points[i]);
  return l;
}

/** Resample a polyline to `n` evenly spaced points along its length. */
export function resample(points: Point[], n = 20): Point[] {
  if (points.length === 0) return [];
  if (points.length === 1) return Array.from({ length: n }, () => ({ ...points[0] }));
  const step = length(points) / (n - 1);
  if (step === 0) return Array.from({ length: n }, () => ({ ...points[0] }));
  const out: Point[] = [{ ...points[0] }];
  let acc = 0;
  const pts = points.map((p) => ({ ...p }));
  for (let i = 1; i < pts.length && out.length < n; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (acc + d >= step) {
      const t = (step - acc) / d;
      const q = { x: pts[i - 1].x + t * (pts[i].x - pts[i - 1].x), y: pts[i - 1].y + t * (pts[i].y - pts[i - 1].y) };
      out.push(q);
      pts.splice(i, 0, q);
      acc = 0;
    } else {
      acc += d;
    }
  }
  while (out.length < n) out.push({ ...points[points.length - 1] });
  return out;
}

export interface StrokeCheckOptions {
  /** Size of the drawing box in stroke-data units (Hanzi Writer: 1024). */
  box?: number;
  /** Max start/end distance as a fraction of the box. */
  endpointTolerance?: number;
  /** Max mean point distance as a fraction of the box. */
  shapeTolerance?: number;
}

export interface StrokeCheck {
  ok: boolean;
  reason?: "direction" | "shape" | "too_short";
  meanDistance: number;
}

/** Steps 2 and 3 of the spec: direction (endpoints) then shape (resampled mean distance). */
export function scoreStroke(drawn: Point[], expected: Point[], opts: StrokeCheckOptions = {}): StrokeCheck {
  const box = opts.box ?? 1024;
  const endTol = (opts.endpointTolerance ?? 0.18) * box;
  const shapeTol = (opts.shapeTolerance ?? 0.1) * box;
  if (drawn.length < 2 || length(drawn) < box * 0.02) return { ok: false, reason: "too_short", meanDistance: Infinity };
  const a = resample(drawn);
  const b = resample(expected);
  const mean = a.reduce((s, p, i) => s + dist(p, b[i]), 0) / a.length;
  // Short strokes (dots, dakuten) get a tolerance scaled to their length,
  // or a reversed dot would land within tolerance at both ends.
  // Floor at 8% of the box so a correctly drawn but slightly offset dot still passes.
  const tol = Math.max(Math.min(endTol, 0.5 * length(expected)), 0.08 * box);
  if (dist(a[0], b[0]) > tol || dist(a[a.length - 1], b[b.length - 1]) > tol) {
    return { ok: false, reason: "direction", meanDistance: mean };
  }
  // The start-to-end vectors must point the same way.
  const dv = { x: a[a.length - 1].x - a[0].x, y: a[a.length - 1].y - a[0].y };
  const ev = { x: b[b.length - 1].x - b[0].x, y: b[b.length - 1].y - b[0].y };
  if (dv.x * ev.x + dv.y * ev.y <= 0) return { ok: false, reason: "direction", meanDistance: mean };
  if (mean > shapeTol) return { ok: false, reason: "shape", meanDistance: mean };
  // A zig-zag can land near a short stroke at both ends and on average; its
  // path is much longer than the stroke. Allow wobble, with slack for dots.
  const expLen = length(expected);
  if (length(drawn) > Math.max(2.5 * expLen, expLen + 0.15 * box)) return { ok: false, reason: "shape", meanDistance: mean };
  return { ok: true, meanDistance: mean };
}

/**
 * Step 4: order. Given drawn strokes in sequence and the expected strokes,
 * returns mistakes per expected stroke, matching the drawn stroke only
 * against the *next* expected stroke. A drawn stroke that fails counts as a
 * miss on the current expected stroke.
 */
export function mistakesFromRawStrokes(drawn: Point[][], expected: Point[][], opts?: StrokeCheckOptions): number[] {
  const mistakes = expected.map(() => 0);
  let idx = 0;
  for (const stroke of drawn) {
    if (idx >= expected.length) break;
    if (scoreStroke(stroke, expected[idx], opts).ok) idx++;
    else mistakes[idx]++;
  }
  // Strokes never completed count as failed.
  for (let i = idx; i < expected.length; i++) mistakes[i] = Math.max(mistakes[i], 1);
  return mistakes;
}
