/**
 * "Japan in the Wild" sign feed and answer checking.
 *
 * A sign item is shown only when every character of its highlighted word is
 * in the learner's learned set. The DB RPC `get_sign_feed` is the source of
 * truth; `filterFeed` mirrors it for tests and for local fallbacks.
 */

export type SignQuestionType = "meaning" | "reading" | "find" | "write";

export interface SignItem {
  id: number;
  sign_id: number;
  word_id: number;
  question_type: SignQuestionType;
  bbox: { x: number; y: number; w: number; h: number };
  prompt: string | null;
  choices: string[] | null;
  answer: string | null;
  word: { text: string; reading: string; meaning: string; character_ids: number[] };
  sign: { image_url: string; category: string; width: number; height: number; license: string; author: string; license_url: string | null };
}

export function isReadyFor(characterIds: number[], learned: Set<number>): boolean {
  return characterIds.length > 0 && characterIds.every((id) => learned.has(id));
}

export function filterFeed<T extends { word: { character_ids: number[] } }>(items: T[], learned: Set<number>): T[] {
  return items.filter((i) => isReadyFor(i.word.character_ids, learned));
}

const KATA_TO_HIRA_OFFSET = 0x60;

/** Normalize a typed reading: trim, NFKC, katakana -> hiragana, drop spaces and dots. */
export function normalizeReading(s: string): string {
  return s
    .normalize("NFKC")
    .trim()
    .replace(/[\s.・]/g, "")
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - KATA_TO_HIRA_OFFSET));
}

export interface SignAnswer {
  /** For meaning/reading: the chosen or typed answer. For find: the tapped point in original image pixels. */
  value?: string;
  tap?: { x: number; y: number };
}

export function checkSignAnswer(item: Pick<SignItem, "question_type" | "bbox" | "answer" | "word">, a: SignAnswer): boolean {
  switch (item.question_type) {
    case "meaning":
      return !!a.value && a.value.trim().toLowerCase() === (item.answer ?? item.word.meaning).trim().toLowerCase();
    case "reading":
      return !!a.value && normalizeReading(a.value) === normalizeReading(item.answer ?? item.word.reading);
    case "find": {
      if (!a.tap) return false;
      // Allow a 10% margin around the box so near-misses on small words count.
      const mx = item.bbox.w * 0.1;
      const my = item.bbox.h * 0.1;
      return (
        a.tap.x >= item.bbox.x - mx && a.tap.x <= item.bbox.x + item.bbox.w + mx &&
        a.tap.y >= item.bbox.y - my && a.tap.y <= item.bbox.y + item.bbox.h + my
      );
    }
    case "write":
      // Write items are graded by the trace scorer, not here.
      return true;
  }
}
