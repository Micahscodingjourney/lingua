/** Hepburn romaji for learners who can't read kana yet. One entry per beat, to sit under each kana. */
import { splitMora, stripUnspoken, toHiragana } from "../speech/kana.ts";
import type { PhraseWord } from "./types.ts";

const ROWS: [consonant: string, kana: string][] = [
  ["", "あいうえお"],
  ["k", "かきくけこ"],
  ["g", "がぎぐげご"],
  ["s", "さしすせそ"],
  ["z", "ざじずぜぞ"],
  ["t", "たちつてと"],
  ["d", "だぢづでど"],
  ["n", "なにぬねの"],
  ["h", "はひふへほ"],
  ["b", "ばびぶべぼ"],
  ["p", "ぱぴぷぺぽ"],
  ["m", "まみむめも"],
  ["r", "らりるれろ"],
];
const ROMAJI: Record<string, string> = { や: "ya", ゆ: "yu", よ: "yo", わ: "wa", を: "o", ん: "n", ゔ: "vu" };
for (const [c, kana] of ROWS) Array.from(kana).forEach((k, i) => (ROMAJI[k] = c + "aiueo"[i]));
Object.assign(ROMAJI, { し: "shi", じ: "ji", ち: "chi", ぢ: "ji", つ: "tsu", づ: "zu", ふ: "fu" });

const SMALL: Record<string, string> = { ゃ: "a", ゅ: "u", ょ: "o", ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o" };

function one(mora: string): string {
  const h = toHiragana(mora);
  if (h.length === 1) return ROMAJI[h] ?? "";
  const base = ROMAJI[h[0]] ?? "";
  const vowel = SMALL[h[1]] ?? "";
  if ("ゃゅょ".includes(h[1])) {
    const stem = base.slice(0, -1);
    return /^(sh|ch|j)$/.test(stem) ? stem + vowel : `${stem}y${vowel}`;
  }
  return base.slice(0, -1) + vowel;
}

/** "きって" → ["ki", "t", "te"], "コーヒー" → ["ko", "o", "hi", "i"]. */
export function romajiBeats(kana: string): string[] {
  const beats = splitMora(kana);
  const out = beats.map(one);
  beats.forEach((b, i) => {
    if (b === "ー") out[i] = out[i - 1]?.slice(-1) ?? "";
    if (toHiragana(b) !== "っ") return;
    const next = out[i + 1] ?? "";
    out[i] = next.startsWith("ch") ? "t" : next.slice(0, 1);
  });
  return out;
}

/** は and へ on their own are particles, said "wa" and "e". は keeps that sound at the end of こんにちは. */
const PARTICLES: Record<string, string> = { は: "wa", へ: "e", こんにちは: "wa", こんばんは: "wa" };

/** Romaji for each beat of each word. */
export function romajiWords(words: readonly Pick<PhraseWord, "text" | "reading">[]): string[][] {
  const kana = words.map((w) => stripUnspoken(w.reading ?? w.text));
  // Spelled in one go, because a small っ takes its letter from whatever comes next.
  const beats = romajiBeats(kana.join(""));
  return kana.map((k) => {
    const mine = beats.splice(0, splitMora(k).length);
    return PARTICLES[k] ? [...mine.slice(0, -1), PARTICLES[k]] : mine;
  });
}
