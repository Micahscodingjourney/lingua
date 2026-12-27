/** What a blank gives away, and what to choose from when speaking isn't an option. */
import { splitMora } from "@/lib/speech/kana";
import type { WatchLine, WatchWord } from "./types";
import { kanaOf, type Support } from "./weave";

export interface Clues {
  /** Show the English. */
  meaning: boolean;
  /** Show this many beats from the start. */
  beats: number;
}

/**
 * Every hint and every miss gives a little more, so nobody gets stuck: first
 * the meaning, then the word beat by beat. The last beat is left to say.
 */
export function cluesFor(support: Support = "meaning", help: number, beats: number): Clues {
  const steps = (support === "start" ? 2 : support === "meaning" ? 1 : 0) + help;
  return { meaning: steps > 0, beats: Math.max(0, Math.min(beats - 1, steps - 1)) };
}

/** Words nearly every video has, for a script too short to pick from. */
const SPARE: WatchWord[] = [
  { text: "時間", reading: "じかん", base: "時間", meaning: "time" },
  { text: "友達", reading: "ともだち", base: "友達", meaning: "friend" },
  { text: "名前", reading: "なまえ", base: "名前", meaning: "name" },
  { text: "電話", reading: "でんわ", base: "電話", meaning: "phone" },
];

/** The word and three others from around the same moment, in an order that stays put. */
export function choicesFor(lines: readonly WatchLine[], line: number, word: number, count = 4): WatchWord[] {
  const answer = lines[line].words[word];
  const said = kanaOf(answer);
  const beats = splitMora(said ?? answer.text).length;
  const taken = new Set([answer.base, answer.text, said]);
  const others: { w: WatchWord; far: number }[] = [];
  lines.forEach((l, i) => {
    for (const w of l.words) {
      const kana = kanaOf(w);
      if (!w.base || !w.meaning || !kana || w.meaning === answer.meaning || taken.has(w.base) || taken.has(w.text) || taken.has(kana)) continue;
      taken.add(w.base).add(w.text).add(kana);
      // Similar length first, so the squares don't give it away. Then what was heard recently.
      others.push({ w, far: Math.abs(splitMora(kana).length - beats) * 20 + Math.abs(i - line) + (i === line ? 6 : 0) });
    }
  });
  others.sort((a, b) => a.far - b.far);
  const picked = [...others.map((o) => o.w), ...SPARE.filter((w) => !taken.has(w.base!))].slice(0, count - 1);
  picked.splice(Math.floor(lines[line].start / 100) % count, 0, answer);
  return picked;
}
