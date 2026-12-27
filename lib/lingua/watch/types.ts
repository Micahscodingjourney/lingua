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
  /** Every character of the word is learned in Lingua, so it needs no furigana. */
  known?: boolean;
}

/** A subtitle line, in milliseconds from the start of the video. */
export interface RawLine {
  start: number;
  end: number;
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
