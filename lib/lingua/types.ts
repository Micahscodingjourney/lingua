/**
 * UI-side data contract for Lingua v2.
 * These are the shapes the screens render. The backend / Supabase threads
 * own the real schema; map rows into these types at the data-fetching layer.
 */

export type Script = "hiragana" | "katakana" | "kanji";
export type Tier = "N5" | "N4" | "N3" | "N2" | "N1";

export interface CharacterItem {
  id: string; // seed format: "hira-3042", "hira-304d-3083" (きゃ), "kanji-51fa"; see ids.ts
  char: string; // the glyph, e.g. "あ"
  script: Script;
  /** Romaji for kana. */
  romaji?: string;
  /** Kanji only: 1–2 most common readings, in kana. */
  onyomi?: string[];
  kunyomi?: string[];
  meaning?: string; // English gloss for kanji
  mnemonic?: string;
  /** Kanji only: 2–4 example words using already-known characters. */
  examples?: ExampleWord[];
  /**
   * Stroke count as taught in Japanese schools. The stroke data can split a
   * stroke into pieces (youyin's あ and お have 4 pieces, schoolbook count is 3),
   * so show this number to learners and let the scorer use the data's count.
   */
  strokeCount?: number;
}

export interface ExampleWord {
  word: string; // written form, unknown kanji already replaced by kana
  reading: string; // kana
  meaning: string;
}

export type MasteryState = "new" | "learning" | "review" | "learned";

export interface ModuleSummary {
  id: string;
  title: string; // "あ row", "Numbers"
  subtitle?: string; // "a · i · u · e · o"
  script: Script;
  tier?: Tier;
  characters: CharacterItem[];
  /** 0..1, share of characters at "learned" in SRS. Next module opens at 0.8. */
  learnedRatio: number;
  locked: boolean;
  /** Every third module ends with a checkpoint. */
  hasCheckpoint?: boolean;
}

export interface Stage {
  id: string; // "hiragana", "katakana", "N5"...
  label: string; // "Hiragana"
  labelJp: string; // "ひらがな"
  modules: ModuleSummary[];
  learnedRatio: number;
  locked: boolean;
}

/** Per-character result reported by TraceCard. */
export interface TraceResult {
  char: string;
  totalStrokes: number;
  /** strokes correct on the first try */
  firstTryStrokes: number;
  totalMistakes: number;
  /** misses per stroke, index = stroke number */
  mistakesPerStroke: number[];
  /** firstTryStrokes / totalStrokes */
  score: number;
  grade: TraceGrade;
  mode: TraceMode;
  durationMs: number;
}

export type TraceGrade = "clean" | "pass" | "repeat";
export type TraceMode = "trace" | "blind";

export function gradeFor(score: number): TraceGrade {
  if (score >= 1) return "clean";
  if (score >= 0.7) return "pass";
  return "repeat";
}

/** One item in the review queue. Reviews alternate writing and reading. */
export interface ReviewItem {
  cardId: string;
  character: CharacterItem;
  kind: "write" | "read";
  /** Distractors for the read prompt. */
  choices?: string[];
  prompt?: "reading" | "meaning";
}

/** FSRS-style rating the UI sends back after each review. */
export type ReviewRating = 1 | 2 | 3 | 4; // Again, Hard, Good, Easy

export interface ReviewOutcome {
  cardId: string;
  kind: "write" | "read";
  rating: ReviewRating;
  trace?: TraceResult;
}

/* ---------- Japan in the Wild ---------- */

export type SignCategory = "grocery" | "station" | "restaurant" | "street" | "health";

/** Bounding boxes are stored as fractions of the photo (0..1) so they survive resizing. */
export interface WordBox {
  id: string;
  text: string;
  reading: string;
  meaning: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Character ids this word uses; the photo only appears once all are learned. */
  characterIds: string[];
  /** Optional tighter outline (fractions, clockwise from the text's top-left) for tilted or vertical text. */
  quad?: [number, number][];
}

export interface SignPhoto {
  id: string;
  category: SignCategory;
  imageUrl?: string; // absent in the demo, which renders mock signs
  /** Source pixel size; sets the stage's aspect ratio. Defaults to 4:3. */
  width?: number;
  height?: number;
  alt: string;
  words: WordBox[];
  credit?: { author: string; license: string; sourceUrl?: string };
}

/** 1 focus (zoomed in, rest dimmed), 2 context (wider view), 3 find it (whole photo, tap the word). */
export type SignLevel = 1 | 2 | 3;

export type SignQuestion = (
  | { type: "meaning"; photo: SignPhoto; targetId: string; choices: string[] }
  | { type: "reading"; photo: SignPhoto; targetId: string; choices: string[] }
  | { type: "find"; photo: SignPhoto; targetId: string; prompt: string }
) & { level?: SignLevel };
