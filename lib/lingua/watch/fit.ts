/** How hard a film is for this learner, from the part of the script that is ready. */
import type { Ladder } from "./ladder";
import { splitMora } from "@/lib/speech/kana";
import type { Knows, WatchLine } from "./types";
import { kanaOf, standing } from "./weave";

export interface Fit {
  /** Of the words said, the share this learner knows or has said here. */
  known: number;
  /** The share that is among the 3,000 most used words. */
  everyday: number;
  /** Beats (kana) per second while someone talks. People chat at about seven. */
  speed: number;
}

/** Fewer words than this say little about a whole film. */
const ENOUGH_WORDS = 12;
/** Said here once is good enough to follow it. */
const KNOWN_RUNG = 3;

export function fitOf(lines: readonly WatchLine[], ladder: Ladder, options: { studying?: ReadonlySet<string>; knows?: Knows }): Fit | null {
  let words = 0;
  let known = 0;
  let everyday = 0;
  let beats = 0;
  let ms = 0;
  for (const line of lines) {
    let said = 0;
    for (const w of line.words) {
      said += splitMora(kanaOf(w) ?? "").length;
      if (!w.base) continue;
      words++;
      if (standing({ ...w, base: w.base }, ladder, options) >= KNOWN_RUNG) known++;
      if (w.common && w.common <= 2) everyday++;
    }
    if (!said) continue;
    beats += said;
    ms += line.end - line.start;
  }
  if (words < ENOUGH_WORDS || !ms) return null;
  return { known: known / words, everyday: everyday / words, speed: (beats * 1000) / ms };
}
