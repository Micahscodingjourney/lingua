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

/** Shape a saved phrase like a deck phrase, so the same screens can practice it. */
export function toPhrase(s: SavedPhrase): Phrase {
  return {
    id: savedId(s.text),
    deckId: "mine",
    text: s.text,
    reading: s.reading,
    words: [{ text: s.text, ...(s.reading === s.text ? {} : { reading: s.reading }), meaning: s.meaning }],
    meaning: s.meaning,
    scene: s.source ? `From “${s.source.title}”: {}` : "{}",
    guesses: ["", ""],
    tone: "anyone",
    ...(s.example ? { note: s.exampleMeaning ? `${s.example} (${s.exampleMeaning})` : s.example } : {}),
    accept: [],
  };
}
