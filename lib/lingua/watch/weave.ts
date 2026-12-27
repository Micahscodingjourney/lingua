/**
 * Decides, line by line, how a video is mixed: which word gets its English
 * taped over it, which is left blank for the learner to say, and which is
 * marked because they met it earlier.
 *
 * One thing happens per line at most. The same few words are worked up the
 * ladder rather than touching a new one every time, because meeting a word
 * again is what makes it stick. Plain function of the script and the
 * learner's ladder, so it can be re-run after every answer.
 */
import { isKana, splitMora } from "@/lib/speech/kana";
import type { Ladder } from "./ladder";
import { climbIn, rungOf } from "./ladder";
import type { Knows, Pace, Rung, Treatment, WatchLine, WatchWord } from "./types";

/** How much is given away on a blank. Fades as the word gets stronger. */
export type Support = "start" | "meaning" | "none";

export interface LinePlan {
  /** One per word of the line. */
  treatments: Treatment[];
  /** The word this line is about: taped over or left blank. */
  focus: number | null;
  /** For a blank. */
  support?: Support;
}

export interface WeaveOptions {
  pace: Pace;
  /** Dictionary forms the learner studies elsewhere in Lingua (phrase cards). Worth meeting here too. */
  studying?: ReadonlySet<string>;
  /** Everyday words this learner needs no English for. */
  knows?: Knows;
  /** Plan from this line on and keep `previous` before it. */
  from?: number;
  previous?: readonly LinePlan[];
  /** Where in the video this sitting began, in milliseconds. */
  startedAt?: number;
}

/** Milliseconds of video that must pass before the same thing happens again. */
const SPACING: Record<Pace, { say: number; english: number }> = {
  watch: { say: Infinity, english: 6_000 }, // never stops the video
  join: { say: 14_000, english: 9_000 },
  speak: { say: 3_000, english: 20_000 },
};
/** Short enough to say in one go, long enough for the microphone to catch. */
const MIN_BEATS = 2;
const MAX_BEATS = 8;
/** Longer English doesn't fit on the tape. */
const MAX_TAPE = 24;
const MAX_MARKS = 2;

/** How a word is said, or null when we don't know. */
export const kanaOf = (w: WatchWord): string | null => w.reading ?? (isKana(w.text) ? w.text : null);

const beats = (w: WatchWord): number => {
  const kana = kanaOf(w);
  return kana ? splitMora(kana).length : 0;
};
const teachable = (w: WatchWord): w is WatchWord & { base: string; meaning: string } => !!w.base && !!w.meaning;
const sayable = (w: WatchWord) => beats(w) >= MIN_BEATS && beats(w) <= MAX_BEATS;
const tapeable = (w: WatchWord) => !!w.meaning && w.meaning.length <= MAX_TAPE;

/** Where a word stands: what happened here, or else what the learner's cards and level say. */
export function standing(word: WatchWord & { base: string }, ladder: Ladder, { studying, knows = 0 }: Pick<WeaveOptions, "studying" | "knows">): Rung {
  if (ladder.has(word.base)) return rungOf(ladder, word.base);
  if (studying?.has(word.base)) return 1;
  return word.common && word.common <= knows ? 4 : 0;
}

export const supportFor = (rung: Rung): Support => (rung === 0 ? "start" : rung <= 2 ? "meaning" : "none");

interface Candidate {
  index: number;
  word: WatchWord & { base: string; meaning: string };
  rung: Rung;
  /** How much this word is worth working on. */
  worth: number;
}

/** Later lines that use each word, so words that come back are met first. */
function occurrences(lines: readonly WatchLine[]): Map<string, number[]> {
  const at = new Map<string, number[]>();
  lines.forEach((line, i) => {
    for (const w of line.words) {
      if (!w.base) continue;
      const seen = at.get(w.base);
      if (!seen) at.set(w.base, [i]);
      else if (seen[seen.length - 1] !== i) seen.push(i);
    }
  });
  return at;
}

/** Say something soon if a word is part-way up; otherwise prefer the one that is nearly there. */
const SAY_BY_RUNG: Record<Rung, number> = { 0: 0, 1: 2, 2: 4, 3: 3, 4: -3 };

const best = (list: Candidate[], score: (c: Candidate) => number): Candidate | undefined =>
  list.reduce<Candidate | undefined>((top, c) => (top && score(top) >= score(c) ? top : c), undefined);

export function weave(lines: readonly WatchLine[], ladder: Ladder, { pace, studying, knows, from = 0, previous = [], startedAt = lines[0]?.start ?? 0 }: WeaveOptions): LinePlan[] {
  const at = occurrences(lines);
  const gap = SPACING[pace];
  const plans: LinePlan[] = previous.slice(0, from);
  let simulated = ladder;

  const startOfLast = (t: Treatment) => {
    const i = plans.findLastIndex((p) => p.focus !== null && p.treatments[p.focus] === t);
    return i < 0 ? -Infinity : lines[i].start;
  };
  let lastEnglish = startOfLast("english");
  // A sitting opens with some English, and the first blank comes a little sooner than the rest.
  let lastSay = Math.max(startOfLast("say"), startedAt - gap.say * 0.6);

  for (let i = plans.length; i < lines.length; i++) {
    const line = lines[i];
    const treatments: Treatment[] = line.words.map(() => "plain");
    const seenHere = new Set<string>();
    const candidates: Candidate[] = [];
    line.words.forEach((word, index) => {
      if (!teachable(word) || seenHere.has(word.base)) return;
      seenHere.add(word.base);
      const rung = standing(word, simulated, { studying, knows });
      const later = at.get(word.base)!.filter((n) => n > i).length;
      const worth =
        Math.min(later, 4) +
        // Words people use all the time pay off outside this film too.
        (word.common ? 2 - word.common / 2 : 0) +
        (studying?.has(word.base) ? 3 : 0) +
        (rung >= 1 && rung <= 3 ? 2 : 0) +
        (beats(word) > 6 ? -1.5 : 0) +
        (word.known ? 0.5 : 0);
      candidates.push({ index, word, rung, worth });
    });

    const sayDue = pace !== "watch" && line.start - lastSay >= gap.say;
    const englishDue = line.start - lastEnglish >= gap.english;
    const toTape = englishDue ? best(candidates.filter((c) => c.rung === 0 && tapeable(c.word)), (c) => c.worth) : undefined;
    const toSay = sayDue
      ? best(
          candidates.filter((c) => sayable(c.word)),
          // The end of the line is freshest in the ear.
          (c) => c.worth + SAY_BY_RUNG[c.rung] + (c.index + 1) / line.words.length,
        )
      : undefined;

    let plan: LinePlan = { treatments, focus: null };
    // A brand new word that will come back is better met in English first; the blank can wait a line.
    const meetFirst = toTape && toSay?.rung === 0 && (toTape.worth >= 1 || i === 0);
    if (toSay && !meetFirst) {
      treatments[toSay.index] = "say";
      plan = { treatments, focus: toSay.index, support: supportFor(toSay.rung) };
      simulated = climbIn(simulated, toSay.word.base, "said");
      lastSay = line.start;
    } else if (toTape) {
      treatments[toTape.index] = "english";
      plan = { treatments, focus: toTape.index };
      simulated = climbIn(simulated, toTape.word.base, "english");
      lastEnglish = line.start;
    }

    const marks = candidates
      .filter((c) => c.index !== plan.focus && (c.rung === 1 || c.rung === 2))
      .sort((a, b) => a.rung - b.rung || b.worth - a.worth)
      .slice(0, plan.focus === null ? MAX_MARKS : 1);
    for (const m of marks) {
      treatments[m.index] = "spot";
      simulated = climbIn(simulated, m.word.base, "spot");
    }
    plans.push(plan);
  }
  return plans;
}
