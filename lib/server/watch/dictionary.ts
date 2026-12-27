/**
 * Everyday words with one short English meaning each (data/words/common.tsv,
 * from JMdict). Gives every subtitle meanings straight away, with no API
 * calls; meanings that fit the sentence replace them once they are ready.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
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

/** A short English meaning for a word as it is used, or undefined when the word isn't in the list. */
export async function meaningOf(word: JapaneseWord): Promise<string | undefined> {
  if (!word.base) return undefined;
  const words = await dictionary();
  const asWritten = word.form ? undefined : pick(words.get(word.text), { ...word, kind: word.kind === "a" ? "d" : word.kind });
  const entry = asWritten ?? pick(words.get(word.base), word);
  return entry && inEnglish(entry.meaning, word.kind, word.form);
}
