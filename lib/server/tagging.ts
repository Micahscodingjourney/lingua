/**
 * Sign photo tagging pipeline.
 *
 * 1. Admin uploads a photo to the `signs` Storage bucket (signs.status = 'pending').
 * 2. `suggestTags` sends it to Claude's vision API and gets back the sign's
 *    text, a bounding box per word, readings and meanings.
 * 3. The admin page shows the suggestion; the admin fixes and approves it.
 * 4. On approval the words are saved; a DB trigger links each word to its
 *    characters, which is what lets the feed know when a learner is ready.
 *    `linkCharacters` mirrors that split so the admin page can preview
 *    missing glyphs before approving.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import { matchSymbols, ocrPrompt, type OcrSymbol } from "./ocr";
import type { CharBox, Quad } from "./signs";

export const TAGGING_MODEL = "claude-opus-5-5";

/** sign_categories ids seeded by the DB workstream. */
export const SIGN_CATEGORIES = ["grocery", "trains", "restaurants", "streets", "health", "shops", "notices"] as const;

/** signs.kind: what the photo shows (real-world reading media). */
export const MEDIA_KINDS = ["sign", "menu", "packaging", "notice", "board"] as const;

const BBox = z.object({ x: z.number().int(), y: z.number().int(), w: z.number().int(), h: z.number().int() });

export const TagSuggestion = z.object({
  full_text: z.string().describe("All legible Japanese text on the sign, top to bottom, one line per line on the sign."),
  category: z.enum(SIGN_CATEGORIES),
  contains_faces_or_plates: z.boolean().describe("True if a recognizable face or a readable license plate is visible."),
  words: z.array(
    z.object({
      text: z.string().describe("The word exactly as written on the sign."),
      reading: z.string().describe("Reading in hiragana."),
      meaning: z.string().describe("Short English meaning, as a learner would pick it from four choices."),
      bbox: BBox.describe("Tight box around the word, in absolute pixels of the image as you see it."),
      symbol_ids: z
        .array(z.number().int())
        .describe("When OCR symbols are given: the ids of the symbols that spell this word, in reading order. Empty if OCR missed or misread it."),
      suggested_question: z.enum(["meaning", "reading", "find"]),
      distractors: z.array(z.string()).describe("Three plausible but wrong English meanings for a multiple-choice quiz."),
      reading_distractors: z
        .array(z.string())
        .describe("Three plausible but wrong readings in hiragana, close to the real one (e.g. でくち, いりぐち for でぐち)."),
    }),
  ),
});
export type TagSuggestion = z.infer<typeof TagSuggestion>;

/** Exported so the tagging eval can record which prompt produced each score. */
export const TAGGING_SYSTEM_PROMPT = `You tag photos of real Japanese signs, labels and menus for a reading app.
List every learner-useful word on the sign (skip prices, phone numbers and decorative Latin text).
Use the word as written, its standard reading in hiragana, and a short English meaning.
Give bounding boxes in absolute pixel coordinates of the image you see, origin at top left.
If text is unreadable, leave it out rather than guess.`;

// ---- Image size handling (see Claude vision coordinate docs) ----
// Claude 4.7+ models resize images to fit a 2576 px long edge and 4784 visual tokens (28 px patches).
const MAX_EDGE = 2576;
const MAX_TOKENS = 4784;

/** The size Claude resizes an image to before processing. Port of the documented algorithm. */
export function resizedSize(width: number, height: number, maxEdge = MAX_EDGE, maxTokens = MAX_TOKENS): [number, number] {
  const fits = (w: number, h: number) =>
    Math.ceil(w / 28) * 28 <= maxEdge && Math.ceil(h / 28) * 28 <= maxEdge && Math.ceil(w / 28) * Math.ceil(h / 28) <= maxTokens;
  if (fits(width, height)) return [width, height];
  if (height > width) {
    const [h, w] = resizedSize(height, width, maxEdge, maxTokens);
    return [w, h];
  }
  const aspect = width / height;
  let lo = 1;
  let hi = width;
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid, Math.max(roundHalfEven(mid / aspect), 1))) lo = mid;
    else hi = mid;
  }
  return [lo, Math.max(roundHalfEven(lo / aspect), 1)];
}

function roundHalfEven(x: number): number {
  const f = Math.floor(x);
  const d = x - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

/** Map a box from Claude's (possibly resized) image space back to original pixels, clamped to the image. */
export function scaleBBox(b: { x: number; y: number; w: number; h: number }, orig: [number, number], seen: [number, number]) {
  const sx = orig[0] / seen[0];
  const sy = orig[1] / seen[1];
  const x = Math.max(0, Math.min(b.x, seen[0]));
  const y = Math.max(0, Math.min(b.y, seen[1]));
  const w = Math.max(1, Math.min(b.w, seen[0] - x));
  const h = Math.max(1, Math.min(b.h, seen[1] - y));
  return { x: Math.round(x * sx), y: Math.round(y * sy), w: Math.round(w * sx), h: Math.round(h * sy) };
}

export class TaggingRefusedError extends Error {}

export function taggingUserPrompt(seen: [number, number], ocr?: OcrSymbol[]): string {
  const base = `The image you see is ${seen[0]}x${seen[1]} pixels. Tag this sign.`;
  if (!ocr?.length) return base;
  return `${base}

OCR found these characters, one OCR line per row, each as id:character. OCR can misread or miss characters.
For each word, set symbol_ids to the ids that spell it exactly, in reading order. If OCR misread or missed any character of the word, leave symbol_ids empty and give your own bbox.

${ocrPrompt(ocr)}`;
}

/** Where a word's box came from: OCR symbols (tight, with a quad and per-character boxes) or Claude's estimate. */
export type BoxSource = "ocr" | "claude";

export type TaggedWord = TagSuggestion["words"][number] & { box_source: BoxSource; quad?: Quad; char_boxes?: CharBox[] };

/** The suggestion plus the model that actually answered (a server-side fallback may serve another one). */
export type TagResult = Omit<TagSuggestion, "words"> & { words: TaggedWord[]; model: string };

export async function suggestTags(
  image: { base64: string; mediaType: "image/jpeg" | "image/png" | "image/webp"; width: number; height: number },
  client = new Anthropic(),
  /** OCR symbols in source pixels (ocr.ts). When given, words reuse their outlines. */
  ocr?: OcrSymbol[],
): Promise<TagResult> {
  const seen = resizedSize(image.width, image.height);
  const message = await client.beta.messages.parse({
    model: TAGGING_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(TagSuggestion) },
    system: TAGGING_SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.base64 } },
          { type: "text", text: taggingUserPrompt(seen, ocr) },
        ],
      },
    ],
  });
  if (message.stop_reason === "refusal") throw new TaggingRefusedError(message.stop_details?.explanation ?? "refused");
  if (!message.parsed_output) throw new Error(`No parsed output (stop_reason: ${message.stop_reason})`);
  const out = message.parsed_output;
  return {
    ...out,
    model: message.model,
    words: out.words.map((w): TaggedWord => {
      const m = ocr ? matchSymbols(w.text, w.symbol_ids, ocr) : null;
      if (m) return { ...w, bbox: m.bbox, quad: m.quad, char_boxes: m.char_boxes, box_source: "ocr" };
      return { ...w, bbox: scaleBBox(w.bbox, [image.width, image.height], seen), box_source: "claude" };
    }),
  };
}

// ---- Linking words to characters ----

/** Characters that never block a word: small tsu, iteration marks, punctuation. ー is a real katakana lesson, so it is not here. */
const IGNORABLE = new Set(["っ", "ッ", "々", "・", "〜", "～", "、", "。", "「", "」", " ", "　"].map((c) => c.normalize("NFKC")));
/** After NFKC, fullwidth and enclosed forms (～, ㈱, ①) become ASCII; ASCII punctuation and digits never block a word. */
const ASCII_IGNORABLE = /^[\x20-\x2f\x30-\x39\x3a-\x40\x5b-\x60\x7b-\x7e]$/;

/**
 * Split a word into character ids by greedy longest match on glyphs, so the
 * combo glyphs (きゃ, ティ) win over their parts. Returns missing glyphs so
 * the admin can see that a word needs content that isn't seeded yet.
 */
export function linkCharacters(text: string, glyphToId: Map<string, string>): { character_ids: string[]; missing: string[] } {
  const maxLen = Math.max(1, ...[...glyphToId.keys()].map((g) => [...g].length));
  const chars = [...text.normalize("NFKC")];
  const ids: string[] = [];
  const missing: string[] = [];
  for (let i = 0; i < chars.length; ) {
    let matched = false;
    for (let len = Math.min(maxLen, chars.length - i); len >= 1; len--) {
      const g = chars.slice(i, i + len).join("");
      const id = glyphToId.get(g);
      if (id !== undefined) {
        if (!ids.includes(id)) ids.push(id);
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) {
      if (!IGNORABLE.has(chars[i]) && !ASCII_IGNORABLE.test(chars[i])) missing.push(chars[i]);
      i++;
    }
  }
  return { character_ids: ids, missing };
}
