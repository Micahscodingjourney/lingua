/**
 * "Japan in the Wild" sign feed and answer checking.
 *
 * A sign item is shown only when every character of its highlighted word is
 * in the learner's learned set. The DB RPC `get_sign_feed` is the source of
 * truth; `filterFeed` mirrors it for tests and for local fallbacks.
 */

export type SignQuestionType = "meaning" | "reading" | "find" | "write";

/**
 * Difficulty of a photo item for one learner: 1 focus (zoomed in, rest dimmed),
 * 2 context (wider view), 3 find it (whole photo, tap the word).
 */
export type SignLevel = 1 | 2 | 3;

/** Two right in a row move up a level; a wrong answer moves down one. Mirrors sign_item_level() in SQL. */
export function levelFromHistory(correct: boolean[]): SignLevel {
  let level = 1;
  let streak = 0;
  for (const ok of correct) {
    if (ok) {
      streak += 1;
      if (streak >= 2 && level < 3) {
        level += 1;
        streak = 0;
      }
    } else {
      level = Math.max(1, level - 1);
      streak = 0;
    }
  }
  return level as SignLevel;
}

/**
 * The question actually asked. At level 3 every item becomes find-it, so a
 * tap is checked against the box whatever the stored type. Write items stay.
 */
export function effectiveQuestionType(stored: SignQuestionType, level: SignLevel): SignQuestionType {
  return level === 3 && stored !== "write" ? "find" : stored;
}

/** A word's box in the ORIGINAL photo's pixels (signs.width x signs.height), origin top left. */
export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Four corners in source pixels, clockwise from the text's top-left. Follows tilted or vertical text. */
export type Quad = [[number, number], [number, number], [number, number], [number, number]];

/** One character's outline inside a word, in reading order. */
export interface CharBox {
  ch: string;
  quad: Quad;
}

/** signs.kind */
export type MediaKind = "sign" | "menu" | "packaging" | "notice" | "board";

/** One row of get_sign_feed() (supabase/migrations/..._signs.sql). */
export interface SignFeedRow {
  item_id: string;
  sign_id: string;
  storage_path: string;
  image_url: string | null;
  width: number;
  height: number;
  category: string;
  kind: MediaKind;
  location: string | null;
  title: string | null;
  license: string;
  license_url: string | null;
  author: string;
  source_url: string | null;
  word_id: number;
  word_text: string;
  word_reading: string;
  word_meaning: string;
  bbox_x: number;
  bbox_y: number;
  bbox_w: number;
  bbox_h: number;
  quad: Quad | null;
  char_boxes: CharBox[] | null;
  question_type: SignQuestionType;
  prompt: string | null;
  choices: string[];
  /** The caller's level on this item (sign_item_level). */
  level: SignLevel;
}

/** What the client gets for one quiz card. Reading and meaning stay server-side until answered; the answer column is never readable by learners. */
export interface SignFeedItem {
  id: string;
  questionType: SignQuestionType;
  level: SignLevel;
  prompt: string | null;
  choices: string[];
  word: { text: string };
  /** Source-image pixels. Divide by sign.width/height for 0..1 fractions; send taps back in the same pixel space. */
  bbox: BBox;
  /** Tighter outline than bbox when the tagger had one (OCR); null for older items. */
  quad: Quad | null;
  /** Per-character outlines, for highlighting only the learned kanji of a word. */
  chars: CharBox[] | null;
  sign: {
    id: string;
    imageUrl: string;
    width: number;
    height: number;
    category: string;
    kind: MediaKind;
    location: string | null;
    credit: { title: string | null; author: string; license: string; licenseUrl: string | null; sourceUrl: string | null };
  };
}

export function toFeedItem(r: SignFeedRow, imageUrl: string): SignFeedItem {
  return {
    id: r.item_id,
    questionType: effectiveQuestionType(r.question_type, r.level ?? 1),
    level: r.level ?? 1,
    prompt: r.prompt,
    // Shuffle so the answer's position doesn't leak. Meaning and reading items carry 4 choices; find/write none.
    choices: effectiveQuestionType(r.question_type, r.level ?? 1) === "find" ? [] : shuffle(r.choices ?? []),
    word: { text: r.word_text },
    bbox: { x: r.bbox_x, y: r.bbox_y, w: r.bbox_w, h: r.bbox_h },
    quad: r.quad ?? null,
    chars: r.char_boxes ?? null,
    sign: {
      id: r.sign_id,
      imageUrl,
      width: r.width,
      height: r.height,
      category: r.category,
      kind: r.kind ?? "sign",
      location: r.location,
      credit: { title: r.title ?? null, author: r.author, license: r.license, licenseUrl: r.license_url, sourceUrl: r.source_url },
    },
  };
}

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function isReadyFor(characterIds: string[], learned: Set<string>): boolean {
  return characterIds.length > 0 && characterIds.every((id) => learned.has(id));
}

/** Mirrors get_sign_feed's filter, for tests and local fallbacks. */
export function filterFeed<T extends { character_ids: string[] }>(items: T[], learned: Set<string>): T[] {
  return items.filter((i) => isReadyFor(i.character_ids, learned));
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

export interface CheckableItem {
  question_type: SignQuestionType;
  bbox: BBox;
  answer: string;
  /** Photo size in pixels, used to pad find-it boxes for finger taps. */
  image?: { width: number; height: number };
}

/** Find-it padding: the larger of 10% of the box or 4% of the photo's short side (a fingertip on a phone). */
export const TAP_PAD_BOX = 0.1;
export const TAP_PAD_IMAGE_SHORT_SIDE = 0.04;

export function checkSignAnswer(item: CheckableItem, a: SignAnswer): boolean {
  switch (item.question_type) {
    case "meaning":
      return !!a.value && a.value.trim().toLowerCase() === item.answer.trim().toLowerCase();
    case "reading":
      return !!a.value && normalizeReading(a.value) === normalizeReading(item.answer);
    case "find": {
      if (!a.tap) return false;
      const imagePad = item.image ? Math.min(item.image.width, item.image.height) * TAP_PAD_IMAGE_SHORT_SIDE : 0;
      const mx = Math.max(item.bbox.w * TAP_PAD_BOX, imagePad);
      const my = Math.max(item.bbox.h * TAP_PAD_BOX, imagePad);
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
