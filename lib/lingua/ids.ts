import type { Script } from "./types";

const PREFIX: Record<Script, string> = { hiragana: "hira", katakana: "kata", kanji: "kanji" };

/**
 * Character id in the same format as the seed and backend
 * (scripts/db/build-seed.mjs): script prefix + code points in hex.
 * あ → "hira-3042", きゃ → "hira-304d-3083", 出 → "kanji-51fa".
 */
export function characterId(glyph: string, script: Script): string {
  return `${PREFIX[script]}-${Array.from(glyph, (c) => c.codePointAt(0)!.toString(16)).join("-")}`;
}
