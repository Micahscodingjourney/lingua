/**
 * Watch: learn from a Japanese video. Shared by the server (which prepares
 * lines) and the player (which decides, line by line, what the learner sees).
 */

/** One piece of a subtitle line. Same shape as the news reader's tokens, plus what the player needs. */
export interface WatchWord {
  text: string;
  /** Hiragana, only for words written with kanji. */
  reading?: string;
  /** English that can stand in for the word in this line ("park", "took a walk"). */
  meaning?: string;
  /** Dictionary form. The learner's progress on a word is kept under this key. */
  base?: string;
  /** What to know about the dictionary form when the word is used in another one: たべる, "to eat" for 食べました, "ate". */
  plain?: { reading?: string; meaning?: string };
  /** Every character of the word is learned in Lingua, so it needs no furigana. */
  known?: boolean;
  /** How much it is used: 1 for the 1,000 most used words, 2 for the next 2,000, 3 for the next 5,000. Rarer words have none. */
  common?: 1 | 2 | 3;
}

/** A subtitle line, in milliseconds from the start of the video. */
export interface RawLine {
  start: number;
  end: number;
  text: string;
}

/** A learner's correction of a line that was heard wrong. No text: nobody says this. */
export interface Fix {
  start: number;
  text: string;
}

export interface WatchLine {
  start: number;
  end: number;
  words: WatchWord[];
  /** The whole line in natural English, shown only when the learner peeks. */
  en?: string;
}

/**
 * How a word is shown while its line plays:
 * - english: the English is taped over the Japanese, so you hear one and read the other
 * - spot: in Japanese, marked, because you met it in English before
 * - say: left blank; the video waits and you say it
 */
export type Treatment = "plain" | "english" | "spot" | "say";

/** How much the learner wants to speak. */
export type Pace = "watch" | "join" | "speak";

/** Which words need no English: none, the 1,000 most used, or the 3,000 most used. Counted like `common`. */
export type Knows = 0 | 1 | 2;

/**
 * How well a learner knows a word from watching:
 * 0 new, 1 met (seen in English), 2 heard (seen in Japanese since), 3 said, 4 yours.
 */
export type Rung = 0 | 1 | 2 | 3 | 4;

export interface WordState {
  base: string;
  rung: Rung;
  seen: number;
  said: number;
  missed: number;
}
