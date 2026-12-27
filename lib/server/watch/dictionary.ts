/**
 * Everyday words with one short English meaning each (data/words/common.tsv,
 * from JMdict), and how much each is used. Gives every subtitle meanings straight away, with no API
 * calls; meanings that fit the sentence replace them once they are ready.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { WatchWord } from "@/lib/lingua/watch/types";
import { toHiragana } from "@/lib/speech/kana";
import type { JapaneseWord, WordKind } from "../japanese";
import { inEnglish } from "./english";

interface Entry {
  reading: string;
  kind: WordKind;
  meaning: string;
}

const FILE = path.join(process.cwd(), "data", "words", "common.tsv");

let loading: Promise<Map<string, Entry[]>> | undefined;
function dictionary(): Promise<Map<string, Entry[]>> {
  loading ??= readFile(FILE, "utf8").then(
    (tsv) => {
      const words = new Map<string, Entry[]>();
      for (const row of tsv.split("\n")) {
        const [spelling, reading, kind, meaning] = row.split("\t");
        if (!meaning) continue;
        const entry = { reading, kind: kind as WordKind, meaning };
        const same = words.get(spelling);
        if (same) same.push(entry);
        else words.set(spelling, [entry]);
      }
      return words;
    },
    (e) => {
      loading = undefined;
      throw e;
    },
  );
  return loading;
}

/** The most used words, most used first (data/words/everyday.txt, from wordfreq). */
const RANKED = path.join(process.cwd(), "data", "words", "everyday.txt");
let ranking: Promise<Map<string, number>> | undefined;
function ranks(): Promise<Map<string, number>> {
  ranking ??= readFile(RANKED, "utf8").then(
    (list) => new Map(list.trim().split("\n").map((w, i) => [w, i])),
    (e) => {
      ranking = undefined;
      throw e;
    },
  );
  return ranking;
}

/** How much people use a word. Undefined past the 8,000 most used. */
export async function commonness(base: string): Promise<WatchWord["common"]> {
  const all = await ranks();
  // お弁当 is as common as 弁当.
  const rank = all.get(base) ?? all.get(base.replace(/^[おご]/, ""));
  return rank === undefined ? undefined : rank < 1000 ? 1 : rank < 3000 ? 2 : 3;
}

/** How many kana two readings share from the start: picks あく or ひらく for 開いた. */
function shared(a: string, b: string): number {
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n;
}

function pick(entries: Entry[] | undefined, word: JapaneseWord): Entry | undefined {
  if (!entries) return undefined;
  const heard = word.reading ?? toHiragana(word.text);
  // 散歩する is a verb made from a noun, so nouns are fine for verbs, but not the other way round.
  const usable = entries.filter((e) => e.kind === word.kind || (word.kind === "v" && e.kind === "n") || (word.kind !== "v" && word.kind !== "a" && e.kind !== "v" && e.kind !== "a"));
  return usable.reduce<Entry | undefined>((best, e) => {
    if (!best) return e;
    const score = (x: Entry) => shared(heard, x.reading) * 2 + (x.kind === word.kind ? 1 : 0);
    return score(e) > score(best) ? e : best;
  }, undefined);
}

/** A short English meaning for a word as it is used, and for its dictionary form. Empty when the word isn't in the list. */
export async function meaningOf(word: JapaneseWord): Promise<{ meaning?: string; plain?: string }> {
  if (!word.base) return {};
  const words = await dictionary();
  const asWritten = word.form ? undefined : pick(words.get(word.text), { ...word, kind: word.kind === "a" ? "d" : word.kind });
  const plain = pick(words.get(word.base), word);
  const entry = asWritten ?? plain;
  return { meaning: entry && inEnglish(entry.meaning, word.kind, word.form), plain: plain?.meaning };
}
