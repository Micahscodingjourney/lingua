/**
 * Kana helpers for checking speech. Pure functions, no browser APIs.
 *
 * Spoken Japanese is compared mora by mora (きょ・う, not き・ょ・う), after
 * folding spellings that sound the same: を/お, づ/ず, ー and long vowels.
 */

const SMALL = "ゃゅょぁぃぅぇぉゎ";
const VOWEL_ROWS: Record<string, string> = {
  あ: "あかさたなはまやらわがざだばぱゃぁゎ",
  い: "いきしちにひみりぎじぢびぴぃ",
  う: "うくすつぬふむゆるぐずづぶぷゅぅゔ",
  え: "えけせてねへめれげぜでべぺぇ",
  お: "おこそとのほもよろをごぞどぼぽょぉ",
};

export const toHiragana = (s: string): string => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** Remove what nobody says aloud: spaces, punctuation, symbols. Keeps the long mark ー. */
export const stripUnspoken = (s: string): string => s.normalize("NFKC").replace(/[\s\p{P}\p{S}]/gu, "");

export const hasKanji = (s: string): boolean => /[㐀-鿿々]/.test(s);

export const isKana = (s: string): boolean => /^[ぁ-ゖァ-ヺー]+$/.test(s);

/** "きょうは" → ["きょ", "う", "は"]. Small っ, ん and ー are a beat of their own. */
export function splitMora(kana: string): string[] {
  const out: string[] = [];
  for (const c of kana) {
    if (out.length && SMALL.includes(toHiragana(c))) out[out.length - 1] += c;
    else out.push(c);
  }
  return out;
}

/** The vowel a mora ends on, as あいうえお. Undefined for っ and ん. */
function vowelOf(mora: string): string | undefined {
  const last = toHiragana(mora).slice(-1);
  return Object.keys(VOWEL_ROWS).find((v) => VOWEL_ROWS[v].includes(last));
}

const SAME_SOUND: Record<string, string> = { を: "お", ぢ: "じ", づ: "ず", ゔ: "ぶ" };

export interface Mora {
  /** As written in the reading, for display. */
  kana: string;
  /** Folded to how it sounds, for comparison. */
  sound: string;
}

/** Split a kana string into beats, each with the sound it makes. */
export function toMorae(kana: string): Mora[] {
  const out: Mora[] = [];
  for (const m of splitMora(kana)) {
    const h = toHiragana(m);
    const prev = out.length ? vowelOf(out[out.length - 1].sound) : undefined;
    let sound = SAME_SOUND[h] ?? h;
    if (h === "ー") sound = prev ?? "ー";
    // とう sounds like とお and せい like せえ, however the recogniser spells them.
    else if (h === "う" && prev === "お") sound = "お";
    else if (h === "い" && prev === "え") sound = "え";
    out.push({ kana: m, sound });
  }
  return out;
}

const VOICED: [string, string][] = [
  ["かきくけこさしすせそたちつてとはひふへほ", "がぎぐげござじずぜぞだじずでどばびぶべぼ"],
  ["はひふへほ", "ぱぴぷぺぽ"],
];
const unvoice = (s: string): string =>
  Array.from(s, (c) => {
    for (const [plain, voiced] of VOICED) {
      const i = voiced.indexOf(c);
      if (i >= 0) return plain[i];
    }
    return c;
  }).join("");

/** は and へ are read わ and え as particles, and recognisers write either. */
const particle = (s: string): string => (s === "は" ? "わ" : s === "へ" ? "え" : s);

/** 0 when two beats sound the same, 0.5 when only voicing differs (か/が), else 1. */
export function moraDistance(a: string, b: string): number {
  if (a === b || particle(a) === particle(b)) return 0;
  return unvoice(a) === unvoice(b) ? 0.5 : 1;
}

/** Beats that are easy to drop or stretch by ear: long vowels and small っ. */
export function isLightBeat(morae: Mora[], i: number): boolean {
  if (morae[i].sound === "っ") return true;
  return i > 0 && "あいうえお".includes(morae[i].sound) && vowelOf(morae[i - 1].sound) === morae[i].sound;
}
