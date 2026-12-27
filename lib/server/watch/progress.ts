/** Turn what happened during a sitting into word progress and XP. Pure. */
import { climb, newWord, type WordEvent } from "@/lib/lingua/watch/ladder";
import { isSceneId } from "@/lib/lingua/watch/scenes";
import type { WordState } from "@/lib/lingua/watch/types";

export const WATCH_XP = {
  /** The first time the learner says a word right without help. */
  said: 3,
  /** The first time a word reaches the top. */
  yours: 5,
  /** The first time one of Lingua's own scenes is played to the end. */
  scene: 10,
} as const;

/**
 * XP for reaching the end of a film for the first time. Nothing for a YouTube
 * video: there, only what the learner says may count, since YouTube doesn't
 * allow rewards for watching.
 * https://developers.google.com/youtube/terms/developer-policies
 */
export const xpForTheEnd = (id: string): number => (isSceneId(id) ? WATCH_XP.scene : 0);

export interface WordMoment {
  base: string;
  event: WordEvent;
  reading?: string;
  meaning?: string;
  atMs?: number;
}

export interface StoredWord extends WordState {
  /** Highest rung reached by learning it. A word that slips and comes back earns nothing twice. */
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
    // Telling us they know a word moves it up, but only saying it earns something.
    const best = m.event === "known" ? before.best : Math.max(before.best, after.rung);
    if (best >= 3 && before.best < 3) xp += WATCH_XP.said;
    if (best === 4 && before.best < 4) xp += WATCH_XP.yours;
    changed.set(m.base, {
      ...after,
      best,
      reading: m.reading || before.reading,
      meaning: m.meaning || before.meaning,
      at_ms: m.atMs ?? before.at_ms,
    });
  }
  return { words: [...changed.values()], xp };
}
