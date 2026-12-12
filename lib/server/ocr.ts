/**
 * Google Cloud Vision OCR for real-world photos.
 *
 * Vision's DOCUMENT_TEXT_DETECTION returns every character ("symbol") with a
 * four-corner outline in the original image's pixels, including vertical and
 * tilted text. Claude then groups those symbols into dictionary words (see
 * tagging.ts), so word outlines are tight instead of estimated.
 *
 * Needs GOOGLE_VISION_API_KEY. Without it, tagging falls back to Claude-only boxes.
 * Pricing (Dec 2026): first 1,000 images a month free, then $1.50 per 1,000.
 */
import type { Quad } from "./signs";

export interface OcrSymbol {
  /** Index in reading order, as given to Claude. */
  id: number;
  text: string;
  /** Source pixels, clockwise from the character's top-left as read. */
  quad: Quad;
  /** Which OCR line (paragraph-level break) the symbol sits on. */
  line: number;
}

const ENDPOINT = "https://vision.googleapis.com/v1/images:annotate";

interface Vertex {
  x?: number;
  y?: number;
}
interface VisionSymbol {
  text?: string;
  boundingBox?: { vertices?: Vertex[] };
  property?: { detectedBreak?: { type?: string } };
}
interface VisionResponse {
  responses?: {
    error?: { message?: string };
    fullTextAnnotation?: {
      pages?: { blocks?: { paragraphs?: { words?: { symbols?: VisionSymbol[] }[] }[] }[] }[];
    };
  }[];
}

/** Line-ending breaks in Vision's symbol properties. */
const LINE_BREAKS = new Set(["EOL_SURE_SPACE", "LINE_BREAK", "HYPHEN"]);

/** Flatten Vision's page > block > paragraph > word > symbol tree into symbols in reading order. */
export function parseVisionResponse(json: VisionResponse): OcrSymbol[] {
  const r = json.responses?.[0];
  if (r?.error) throw new Error(`vision: ${r.error.message ?? "error"}`);
  const out: OcrSymbol[] = [];
  let line = 0;
  for (const page of r?.fullTextAnnotation?.pages ?? [])
    for (const block of page.blocks ?? [])
      for (const para of block.paragraphs ?? []) {
        for (const word of para.words ?? [])
          for (const s of word.symbols ?? []) {
            const v = s.boundingBox?.vertices ?? [];
            if (!s.text || v.length !== 4) continue;
            // Vision leaves out x or y when it is 0.
            const quad = v.map((p) => [Math.max(0, p.x ?? 0), Math.max(0, p.y ?? 0)]) as Quad;
            out.push({ id: out.length, text: s.text, quad, line });
            if (LINE_BREAKS.has(s.property?.detectedBreak?.type ?? "")) line++;
          }
        // A new paragraph always starts a new line.
        if (out.length && out[out.length - 1].line === line) line++;
      }
  return out;
}

export async function detectText(base64: string, apiKey = process.env.GOOGLE_VISION_API_KEY, fetchImpl: typeof fetch = fetch): Promise<OcrSymbol[]> {
  if (!apiKey) throw new Error("GOOGLE_VISION_API_KEY is not set");
  const res = await fetchImpl(ENDPOINT, {
    method: "POST",
    // Key in a header, not the URL, so it stays out of request logs.
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey },
    body: JSON.stringify({
      requests: [{ image: { content: base64 }, features: [{ type: "DOCUMENT_TEXT_DETECTION" }] }],
    }),
  });
  if (!res.ok) throw new Error(`vision: HTTP ${res.status}`);
  return parseVisionResponse((await res.json()) as VisionResponse);
}

/** The OCR text as Claude sees it: one line per OCR line, each symbol tagged with its id. */
export function ocrPrompt(symbols: OcrSymbol[]): string {
  const lines = new Map<number, OcrSymbol[]>();
  for (const s of symbols) lines.set(s.line, [...(lines.get(s.line) ?? []), s]);
  return [...lines.values()].map((ss) => ss.map((s) => `${s.id}:${s.text}`).join(" ")).join("\n");
}

/** Axis-aligned bound of some quads, in source pixels. */
export function boundsOf(quads: Quad[]): { x: number; y: number; w: number; h: number } {
  const xs = quads.flatMap((q) => q.map((p) => p[0]));
  const ys = quads.flatMap((q) => q.map((p) => p[1]));
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x: Math.round(x), y: Math.round(y), w: Math.max(1, Math.round(Math.max(...xs) - x)), h: Math.max(1, Math.round(Math.max(...ys) - y)) };
}

/**
 * Outline of a run of symbols. On one horizontal line, join the first
 * symbol's left edge to the last one's right edge, which follows a tilt.
 * Otherwise (vertical text, or a word over two lines) use the bounding box.
 */
export function wordQuad(symbols: OcrSymbol[]): Quad {
  const first = symbols[0];
  const last = symbols[symbols.length - 1];
  const cx = (q: Quad) => (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4;
  const cy = (q: Quad) => (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
  const oneLine = symbols.every((s) => s.line === first.line);
  const horizontal = Math.abs(cx(last.quad) - cx(first.quad)) >= Math.abs(cy(last.quad) - cy(first.quad));
  if (symbols.length === 1) return first.quad;
  if (oneLine && horizontal) return [first.quad[0], last.quad[1], last.quad[2], first.quad[3]];
  const b = boundsOf(symbols.map((s) => s.quad));
  return [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x + b.w, b.y + b.h],
    [b.x, b.y + b.h],
  ];
}

/** Compare OCR text to a word: NFKC, no spaces. */
const norm = (s: string) => s.normalize("NFKC").replace(/\s/g, "");

export interface OcrMatch {
  bbox: { x: number; y: number; w: number; h: number };
  quad: Quad;
  char_boxes: { ch: string; quad: Quad }[];
}

/**
 * Resolve the symbol ids Claude picked for a word. Returns null (keep
 * Claude's own box, flag for review) unless the ids exist, are distinct, and
 * spell the word exactly.
 */
export function matchSymbols(word: string, ids: number[], symbols: OcrSymbol[]): OcrMatch | null {
  if (!ids.length || new Set(ids).size !== ids.length) return null;
  const byId = new Map(symbols.map((s) => [s.id, s]));
  const picked = ids.map((id) => byId.get(id));
  if (picked.some((s) => !s)) return null;
  const ss = picked as OcrSymbol[];
  if (norm(ss.map((s) => s.text).join("")) !== norm(word)) return null;
  return { bbox: boundsOf(ss.map((s) => s.quad)), quad: wordQuad(ss), char_boxes: ss.map((s) => ({ ch: s.text, quad: s.quad })) };
}
