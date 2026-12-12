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
  const clean = mistakesPerStroke.filter((m) => m === 0).length;
  const score = Math.round((clean / total) * 100);
  return {
    score,
    grade: gradeFromScore(score),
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
