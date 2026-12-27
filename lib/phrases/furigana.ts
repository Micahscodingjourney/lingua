/** Work out which kana belong over which kanji: 話せます, はなせます → 話(はな)せます. */
import { hasKanji, toHiragana } from "../speech/kana.ts";

export interface Ruby {
  text: string;
  /** Kana to write above, only for kanji and Latin letters. */
  over?: string;
}

const isKanaChar = (c: string) => /[ぁ-ゖァ-ヺー]/.test(c);

export function furigana(text: string, reading?: string): Ruby[] {
  if (!reading || (!hasKanji(text) && Array.from(text).every(isKanaChar))) return [{ text }];
  // Runs of kana in the word anchor the reading; whatever falls between them belongs to the kanji.
  const runs = text.match(/[ぁ-ゖァ-ヺー]+|[^ぁ-ゖァ-ヺー]+/g) ?? [text];
  const pattern = runs.map((r) => (isKanaChar(r[0]) ? toHiragana(r) : "(.+?)")).join("");
  const found = new RegExp(`^${pattern}$`).exec(toHiragana(reading));
  if (!found) return [{ text, over: reading }];
  let n = 1;
  let at = 0;
  return runs.map((r) => {
    const kana = isKanaChar(r[0]);
    const from = at;
    at += kana ? r.length : found[n++].length;
    return kana ? { text: r } : { text: r, over: reading.slice(from, at) };
  });
}
