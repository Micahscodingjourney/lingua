/**
 * Phrases a learner kept for themselves, from a video or anywhere else. Their
 * id is their text, so the same phrase saved on two phones is one card.
 */
import { stripUnspoken } from "../speech/kana.ts";
import { allPhrases } from "./index.ts";
import type { Phrase } from "./types.ts";

export interface SavedPhrase {
  text: string;
  reading: string;
  meaning: string;
  /** The sentence it was met in, and that sentence in English. */
  example?: string;
  exampleMeaning?: string;
  source?: { kind: "video"; videoId: string; startMs: number; endMs: number; title: string };
  addedAt: number;
}

export const MINE = "mine:";
export const savedId = (text: string) => MINE + text;
export const isSaved = (phraseId: string) => phraseId.startsWith(MINE);

/** The deck phrase with this wording, if the decks already teach it. */
export function inDecks(text: string): Phrase | undefined {
  const want = stripUnspoken(text);
  return allPhrases().find((p) => stripUnspoken(p.text) === want || p.accept.some((a) => stripUnspoken(a) === want));
}

/** Films write "to throw" where the decks write "Excuse me". */
const capital = (meaning: string) => meaning.replace(/^[a-z](?![A-Z])/, (c) => c.toUpperCase());

/** Shape a saved phrase like a deck phrase, so the same screens can practice it. */
export function toPhrase(s: SavedPhrase): Phrase {
  return {
    id: savedId(s.text),
    deckId: "mine",
    text: s.text,
    reading: s.reading,
    words: [{ text: s.text, ...(s.reading === s.text ? {} : { reading: s.reading }), meaning: s.meaning }],
    meaning: capital(s.meaning),
    scene: s.source ? `From “${s.source.title}”: {}` : "{}",
    guesses: ["", ""],
    tone: "anyone",
    ...(s.example ? { note: s.exampleMeaning ? `${s.example} (${s.exampleMeaning})` : s.example } : {}),
    accept: [],
  };
}

/** Words that read like a dictionary entry: "station" and "to laugh", but not "came" or "(makes it polite)". */
const NOUN = /^[\p{Script=Han}\p{Script=Katakana}ー]+$/u;
const isEntry = (text: string, meaning: string) => /^to [a-z]+( [a-z]+)?$/.test(meaning) || (NOUN.test(text) && /^[a-z]+( [a-z]+)?$/i.test(meaning));

/**
 * What a saved word could be mistaken for: the learner's other cards, then the
 * words the decks teach. A long meaning hides better among whole phrases.
 */
export function confusable({ meaning }: Pick<Phrase, "meaning">, saved: readonly SavedPhrase[]): Pick<Phrase, "id" | "meaning">[] {
  const own = saved.map(toPhrase);
  if (!/^to /i.test(meaning) && meaning.split("; ")[0].split(" ").length > 3) return [...own, ...allPhrases()];
  const words = allPhrases()
    .flatMap((p) => p.words)
    .map((w) => ({ id: w.text, meaning: w.meaning?.split("; ")[0] ?? "" }))
    .filter((w) => isEntry(w.id, w.meaning));
  return [...own, ...words.map((w) => ({ ...w, meaning: capital(w.meaning) }))];
}
