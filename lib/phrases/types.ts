/**
 * Phrase cards: what a phrase is, and how decks are written.
 *
 * Deck files (lib/phrases/decks) are plain data in the short *Source shapes.
 * lib/phrases/index.ts fills in the rest, so nothing is written twice.
 */

/** One word of a phrase. Same shape as the news reader's tokens. */
export interface PhraseWord {
  text: string;
  /** Kana, only for words with kanji or Latin letters. */
  reading?: string;
  meaning?: string;
}

/** Who you can say it to. */
export type Tone = "friends" | "polite" | "anyone";

export interface Phrase {
  id: string;
  deckId: string;
  /** As written, without furigana. */
  text: string;
  /** The whole phrase in kana. */
  reading: string;
  words: PhraseWord[];
  /** What you'd say in English in the same spot. */
  meaning: string;
  /** What the words actually say, when that's different and worth knowing. */
  literal?: string;
  /** An English scene with {} where the Japanese goes, so the meaning can be guessed. */
  scene: string;
  /** Two wrong meanings that would still make sense at a glance. */
  guesses: readonly [string, string];
  tone: Tone;
  note?: string;
  /** Other spellings or wordings that count when spoken. */
  accept: string[];
}

export interface DialogueLine {
  /** Unique across all decks: "<deck id>.<line number>". Names its recording. */
  id: string;
  who: "you" | "them";
  text: string;
  reading: string;
  words: PhraseWord[];
  meaning: string;
  /** The deck phrase this line practices, if any. */
  phraseId?: string;
  accept: string[];
}

export interface Dialogue {
  title: string;
  /** Where you are and who you're with. */
  setting: string;
  lines: DialogueLine[];
}

export interface Deck {
  id: string;
  /** 1 is the most everyday, 12 the rarest. */
  step: number;
  stage: StageId;
  title: string;
  titleJa: string;
  /** One character that stands for the deck. */
  glyph: string;
  blurb: string;
  phrases: Phrase[];
  dialogue: Dialogue;
}

export type StageId = "everyday" | "people" | "feeling" | "rare";

export interface Stage {
  id: StageId;
  title: string;
  titleJa: string;
  blurb: string;
}

/* ---------- how decks are written ---------- */

/** [written, kana reading, meaning]. Leave out what isn't needed: ["です"], ["水", "みず", "water"]. */
export type WordSource = readonly [text: string, reading?: string, meaning?: string];

export interface PhraseSource {
  id: string;
  words: readonly WordSource[];
  meaning: string;
  literal?: string;
  scene: string;
  guesses: readonly [string, string];
  tone: Tone;
  note?: string;
  accept?: readonly string[];
}

export interface LineSource {
  who: "you" | "them";
  words: readonly WordSource[];
  meaning: string;
  phrase?: string;
  accept?: readonly string[];
}

export interface DeckSource {
  id: string;
  stage: StageId;
  title: string;
  titleJa: string;
  glyph: string;
  blurb: string;
  phrases: readonly PhraseSource[];
  dialogue: { title: string; setting: string; lines: readonly LineSource[] };
}
