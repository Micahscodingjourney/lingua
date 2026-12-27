/** Where a learner stands across the decks, for the shelf and the calls to action. */
import { DECKS } from "./index.ts";
import { toPhrase, type SavedPhrase } from "./mine.ts";
import { dueCards, holdOf, type Hold, type PhraseCards } from "./schedule.ts";
import type { Deck, Phrase } from "./types.ts";

export const holdsOf = (phrases: readonly Phrase[], cards: PhraseCards): Hold[] => phrases.map((p) => holdOf(cards[p.id]));

/** When a deck was last practiced, or 0. */
const touched = (deck: Deck, cards: PhraseCards) => Math.max(0, ...deck.phrases.flatMap((p) => [cards[p.id]?.hear?.lastReview ?? 0, cards[p.id]?.say?.lastReview ?? 0]));

/**
 * The deck to learn from next: the one in progress that was open last, else the
 * first untouched one after the furthest finished deck, else any with new cards.
 */
export function upNext(cards: PhraseCards): Deck | undefined {
  const open = DECKS.filter((d) => holdsOf(d.phrases, cards).includes("new"));
  const started = open.filter((d) => touched(d, cards) > 0).sort((a, b) => touched(b, cards) - touched(a, cards));
  if (started.length) return started[0];
  const furthest = Math.max(0, ...DECKS.filter((d) => !open.includes(d)).map((d) => d.step));
  return open.find((d) => d.step > furthest) ?? open[0];
}

/** Phrases with something due, longest overdue first. */
export const duePhraseIds = (cards: PhraseCards, now: number): string[] => [...new Set(dueCards(cards, now).map((d) => d.phraseId))];

export const metCount = (cards: PhraseCards): number => Object.values(cards).filter((c) => holdOf(c) !== "new").length;

/** The learner's own cards, shaped like a deck so every screen can use them. */
export function mineDeck(saved: readonly SavedPhrase[]): Deck {
  return {
    id: "mine",
    step: 0,
    stage: "everyday",
    title: "Your own cards",
    titleJa: "わたしの札",
    glyph: "私",
    blurb: "Phrases you kept from videos.",
    phrases: saved.map(toPhrase),
    dialogue: { title: "", setting: "", lines: [] },
  };
}
