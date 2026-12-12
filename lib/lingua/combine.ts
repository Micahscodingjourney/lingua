import { gradeFor, type TraceResult } from "./types";

/** Joins per-glyph results into one, as the backend expects for combos: mistakes concatenated in order. */
export function combineResults(text: string, parts: TraceResult[]): TraceResult {
  const totalStrokes = parts.reduce((n, r) => n + r.totalStrokes, 0);
  const firstTryStrokes = parts.reduce((n, r) => n + r.firstTryStrokes, 0);
  const score = totalStrokes ? firstTryStrokes / totalStrokes : 0;
  return {
    char: text,
    totalStrokes,
    firstTryStrokes,
    totalMistakes: parts.reduce((n, r) => n + r.totalMistakes, 0),
    mistakesPerStroke: parts.flatMap((r) => r.mistakesPerStroke),
    score,
    grade: gradeFor(score),
    mode: parts[0]?.mode ?? "trace",
    durationMs: parts.reduce((n, r) => n + r.durationMs, 0),
  };
}
