/**
 * The phrase decks, in order from everyday to rare.
 *
 * Content lives in git rather than the database because every phrase has a
 * recording made from exactly this text (public/audio/phrases). The database
 * only holds what a learner has done with them.
 */
import { hasKanji } from "../speech/kana.ts";
import { atTheCounter, findingYourWay, firstWords } from "./decks/everyday.ts";
import { amongFriends, noWordForIt, soundWords } from "./decks/feeling.ts";
import { dailyRhythm, keepingItGoing, makingFriends } from "./decks/people.ts";
import { fourCharacters, idioms, oldWisdom } from "./decks/rare.ts";
import type { Deck, DeckSource, DialogueLine, Phrase, PhraseWord, Stage, WordSource } from "./types.ts";

export type * from "./types.ts";

export const STAGES: readonly Stage[] = [
  { id: "everyday", title: "Everyday", titleJa: "毎日", blurb: "What you'll need on day one." },
  { id: "people", title: "People", titleJa: "人と", blurb: "Meeting them, and keeping them talking." },
  { id: "feeling", title: "Feeling", titleJa: "気持ち", blurb: "How it sounds when nobody's being formal." },
  { id: "rare", title: "Rare finds", titleJa: "とっておき", blurb: "Lines that make people put down their chopsticks." },
];

const SOURCES: readonly DeckSource[] = [
  firstWords,
  atTheCounter,
  findingYourWay,
  makingFriends,
  keepingItGoing,
  dailyRhythm,
  amongFriends,
  soundWords,
  noWordForIt,
  idioms,
  fourCharacters,
  oldWisdom,
];

function toWord([text, reading, meaning]: WordSource): PhraseWord {
  return { text, ...(reading ? { reading } : {}), ...(meaning ? { meaning } : {}) };
}

/** Spelling and kana of a run of words. The reading keeps punctuation, so pauses show. */
function spell(words: PhraseWord[]): { text: string; reading: string } {
  return {
    text: words.map((w) => w.text).join(""),
    reading: words.map((w) => w.reading ?? w.text).join(""),
  };
}

function toDeck({ phrases: phraseSources, dialogue, ...deck }: DeckSource, i: number): Deck {
  const phrases: Phrase[] = phraseSources.map(({ words: raw, accept, ...rest }) => {
    const words = raw.map(toWord);
    return { ...rest, deckId: deck.id, words, ...spell(words), accept: [...(accept ?? [])] };
  });
  const lines: DialogueLine[] = dialogue.lines.map((l, n) => {
    const words = l.words.map(toWord);
    return {
      id: `${deck.id}.${n + 1}`,
      who: l.who,
      words,
      ...spell(words),
      meaning: l.meaning,
      ...(l.phrase ? { phraseId: l.phrase } : {}),
      accept: [...(l.accept ?? [])],
    };
  });
  return { ...deck, step: i + 1, phrases, dialogue: { title: dialogue.title, setting: dialogue.setting, lines } };
}

export const DECKS: readonly Deck[] = SOURCES.map(toDeck);

const decksById = new Map(DECKS.map((d) => [d.id, d]));
const phrasesById = new Map(DECKS.flatMap((d) => d.phrases.map((p) => [p.id, p] as const)));

export const getDeck = (id: string): Deck | undefined => decksById.get(id);
export const getPhrase = (id: string): Phrase | undefined => phrasesById.get(id);
export const allPhrases = (): Phrase[] => [...phrasesById.values()];
export const decksInStage = (stage: Stage["id"]): Deck[] => DECKS.filter((d) => d.stage === stage);

/** True when a word needs furigana. */
export const needsReading = (w: PhraseWord): boolean => hasKanji(w.text) || /[A-Za-z0-9]/.test(w.text);

/** The first kana of a phrase, for the corner of its card, as on a karuta card. */
export const cornerKana = (p: { reading: string }): string => Array.from(p.reading)[0] ?? "";
