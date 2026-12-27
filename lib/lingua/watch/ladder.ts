/**
 * The ladder: how a word moves from "seen in English" to "yours".
 *
 *   0 new  →  1 met in English  →  2 heard in Japanese  →  3 said  →  4 yours
 *
 * Watching alone only reaches 2. The last two steps have to be spoken.
 */
import type { Rung, WordState } from "./types";

/**
 * - english: it played with its English on screen
 * - spot: it played in Japanese, marked
 * - said: said right, first try, no help
 * - helped: said right after a hint or a second try, or picked from a list
 * - missed: asked to see the answer
 * - known: the learner says they know it already
 * - skipped: couldn't talk just then; says nothing about the word
 */
export type WordEvent = "english" | "spot" | "said" | "helped" | "missed" | "known" | "skipped";

export const RUNG_NAMES: Record<Rung, string> = { 0: "New", 1: "Met", 2: "Heard", 3: "Said", 4: "Yours" };

export const newWord = (base: string): WordState => ({ base, rung: 0, seen: 0, said: 0, missed: 0 });

function nextRung(rung: Rung, event: WordEvent): Rung {
  switch (event) {
    case "english":
      return rung === 0 ? 1 : rung;
    case "spot":
      return rung < 2 ? 2 : rung;
    case "said":
      return rung < 3 ? 3 : 4;
    case "helped":
      return rung < 2 ? 2 : rung;
    case "missed":
      // One slip on a word you know well shouldn't send you back to the English.
      return Math.max(1, rung - 2) as Rung;
    case "known":
      return 4;
    case "skipped":
      return rung;
  }
}

export function climb(state: WordState, event: WordEvent): WordState {
  if (event === "skipped") return state;
  return {
    base: state.base,
    rung: nextRung(state.rung, event),
    seen: state.seen + 1,
    said: state.said + (event === "said" || event === "helped" ? 1 : 0),
    missed: state.missed + (event === "missed" ? 1 : 0),
  };
}

export type Ladder = ReadonlyMap<string, WordState>;

export const rungOf = (ladder: Ladder, base: string): Rung => ladder.get(base)?.rung ?? 0;

/** A new ladder with one word moved; the old one is left alone. */
export function climbIn(ladder: Ladder, base: string, event: WordEvent): Ladder {
  const next = new Map(ladder);
  next.set(base, climb(ladder.get(base) ?? newWord(base), event));
  return next;
}

/** Several copies of what a learner knows as one: for each word, trust the copy that has seen more of it. */
export function mergeLadders(...copies: Iterable<WordState>[]): Map<string, WordState> {
  const all = new Map<string, WordState>();
  for (const copy of copies)
    for (const w of copy) {
      const other = all.get(w.base);
      if (!other || w.seen > other.seen) all.set(w.base, w);
    }
  return all;
}
