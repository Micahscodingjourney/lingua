/**
 * Words that come back. When a new phrase uses a word from one the learner has
 * already met, showing the link helps both stick.
 */
import { hasKanji, stripUnspoken, toHiragana } from "../speech/kana.ts";
import { allPhrases } from "./index.ts";
import type { Phrase, PhraseWord } from "./types.ts";

/** Too common, or too vague on their own, to be worth pointing out. */
const PLAIN = new Set(["します", "する", "して", "してる", "なった", "これ", "それ", "から", "もの", "こと", "です", "ます", "ください", "そう"]);

/**
 * What makes two words the same for a learner: 行く, 行って and 行きます share a
 * kanji read the same way; words in kana have to match whole.
 */
function rootOf(word: PhraseWord): string | null {
  const text = stripUnspoken(word.text);
  if (!word.meaning || !text || PLAIN.has(text)) return null;
  const first = Array.from(text)[0];
  if (!hasKanji(first)) return toHiragana(text).length > 1 ? toHiragana(text) : null;
  // 一石二鳥 and もう一回 share a numeral, not a word.
  return "一二三四五六七八九十".includes(first) ? null : first + toHiragana(word.reading ?? "").slice(0, 1);
}

export interface Echo {
  /** The word as the new phrase writes it. */
  word: string;
  /** The phrase it was met in. */
  from: Phrase;
}

/** The first word of `phrase` that also appears in a phrase the learner has met, if any. */
export function echoIn(phrase: Phrase, met: (id: string) => boolean): Echo | null {
  const known = allPhrases().filter((p) => p.id !== phrase.id && met(p.id));
  for (const w of phrase.words) {
    const root = rootOf(w);
    const from = root && known.find((p) => p.words.some((k) => rootOf(k) === root));
    if (from) return { word: stripUnspoken(w.text), from };
  }
  return null;
}
