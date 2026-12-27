/** Turn what happened during a sitting into word progress and XP. Pure. */
import { climb, newWord, type WordEvent } from "@/lib/lingua/watch/ladder";
import type { WordState } from "@/lib/lingua/watch/types";

export const WATCH_XP = {
  /** The first time the learner says a word right without help. */
  said: 3,
  /** The first time a word reaches the top. */
  yours: 5,
  /** The first time a video is watched to the end. */
  finished: 10,
} as const;

export interface WordMoment {
  base: string;
  event: WordEvent;
  reading?: string;
  meaning?: string;
  atMs?: number;
}

export interface StoredWord extends WordState {
  /** Highest rung ever. A word that slips and comes back earns nothing twice. */
  best: number;
  reading: string;
  meaning: string;
  at_ms: number | null;
}

export function applyMoments(known: ReadonlyMap<string, StoredWord>, moments: readonly WordMoment[]): { words: StoredWord[]; xp: number } {
  const changed = new Map<string, StoredWord>();
  let xp = 0;
  for (const m of moments) {
    const before = changed.get(m.base) ?? known.get(m.base) ?? { ...newWord(m.base), best: 0, reading: "", meaning: "", at_ms: null };
    const after = climb(before, m.event);
    if (after.rung >= 3 && before.best < 3) xp += WATCH_XP.said;
    if (after.rung === 4 && before.best < 4) xp += WATCH_XP.yours;
    changed.set(m.base, {
      ...after,
      best: Math.max(before.best, after.rung),
      reading: m.reading || before.reading,
      meaning: m.meaning || before.meaning,
      at_ms: m.atMs ?? before.at_ms,
    });
  }
  return { words: [...changed.values()], xp };
}
