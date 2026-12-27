/**
 * Films and phrase cards feed each other. A word kept from a film becomes a
 * card with the line it was said in, and words from the learner's cards count
 * as met, so films show them in Japanese and ask for them.
 */
import { getPhrase } from "@/lib/phrases";
import { inDecks, savedId } from "@/lib/phrases/mine";
import { knownPhrases, savedPhrases, type NewCard, type PhraseProgress } from "@/lib/phrases/progress";
import type { WatchLine, WatchWord } from "./types";

export interface Film {
  id: string;
  title: string;
  /** How much later than written the subtitles play, in milliseconds. */
  nudge: number;
}

/** The card for a word: its dictionary form, met in this line. Null when there is nothing to put on it. */
export function cardFor(word: WatchWord, line: WatchLine, film: Film): NewCard | null {
  const { base, plain } = word;
  if (!base || !word.meaning) return null;
  const at = (ms: number) => Math.max(0, Math.round(ms + film.nudge));
  return {
    text: base,
    reading: (plain ? plain.reading : word.reading) ?? base,
    meaning: plain?.meaning ?? word.meaning,
    example: line.words.map((w) => w.text).join("").trim().slice(0, 300),
    ...(line.en ? { exampleMeaning: line.en.slice(0, 400) } : {}),
    source: { kind: "video", videoId: film.id, startMs: at(line.start), endMs: at(line.end), title: (film.title || "a YouTube video").slice(0, 200) },
  };
}

/**
 * Whether the learner has a card for a word: none, fresh (kept, not practiced
 * yet, so it can simply be put back) or held (practiced, or taught by a deck).
 */
export function holding(base: string, { saved, cards }: Pick<PhraseProgress, "saved" | "cards">): "none" | "fresh" | "held" {
  if (saved.some((s) => s.text === base)) return cards[savedId(base)] ? "held" : "fresh";
  return inDecks(base) ? "held" : "none";
}

/** Words the learner studies on cards: everything they kept, and the words of the deck phrases they practiced. */
export function studiedWords(): Set<string> {
  const words = new Set(savedPhrases().map((s) => s.text));
  for (const { id } of knownPhrases()) for (const w of getPhrase(id)?.words ?? []) if (w.meaning) words.add(w.text);
  return words;
}
