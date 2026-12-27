/**
 * Put furigana over the kanji only: 食べ始める → 食(た)べ 始(はじ)める.
 */
import { toHiragana } from "@/lib/speech/kana";

export interface RubyPart {
  text: string;
  /** Kana to show above this part. */
  over?: string;
}

/** Kanji, the repeat mark, and small ヶ as in 一ヶ月. */
const READ = /[\p{Script=Han}々〆ヶ]+/gu;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function rubyParts(text: string, reading?: string): RubyPart[] {
  if (!reading || !/[\p{Script=Han}々〆ヶ]/u.test(text)) return [{ text }];
  const parts: string[] = [];
  let pattern = "";
  let last = 0;
  for (const m of text.matchAll(READ)) {
    if (m.index > last) {
      parts.push(text.slice(last, m.index));
      pattern += `(${escape(toHiragana(text.slice(last, m.index)))})`;
    }
    parts.push(m[0]);
    pattern += "(.+?)";
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    parts.push(text.slice(last));
    pattern += `(${escape(toHiragana(text.slice(last)))})`;
  }
  const match = new RegExp(`^${pattern}$`, "u").exec(toHiragana(reading));
  // The kana around the kanji doesn't line up (5日 → いつか): one reading over all of it.
  if (!match) return [{ text, over: reading }];
  return parts.map((part, i) => (/[\p{Script=Han}々〆ヶ]/u.test(part) ? { text: part, over: match[i + 1] } : { text: part }));
}
