import { describe, expect, it } from "vitest";
import { detectText, matchSymbols, ocrPrompt, parseVisionResponse, wordQuad, type OcrSymbol } from "../ocr";
import { taggingUserPrompt } from "../tagging";

const sym = (text: string, x: number, y: number, w = 40, h = 40, extra: object = {}) => ({
  text,
  boundingBox: { vertices: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }] },
  ...extra,
});
const brk = (type: string) => ({ property: { detectedBreak: { type } } });

/** A station sign: 出口 on one line, 北口 on the next (two paragraphs), plus a symbol at the image edge. */
const vision = {
  responses: [
    {
      fullTextAnnotation: {
        pages: [
          {
            blocks: [
              { paragraphs: [{ words: [{ symbols: [sym("出", 100, 50), sym("口", 140, 52, 40, 40, brk("LINE_BREAK"))] }] }] },
              { paragraphs: [{ words: [{ symbols: [{ text: "北", boundingBox: { vertices: [{}, { x: 40 }, { x: 40, y: 40 }, { y: 40 }] } }, sym("口", 40, 0)] }] }] },
            ],
          },
        ],
      },
    },
  ],
};

describe("parseVisionResponse", () => {
  it("flattens symbols in reading order with line numbers and fills missing zeros", () => {
    const s = parseVisionResponse(vision);
    expect(s.map((x) => x.text).join("")).toBe("出口北口");
    expect(s.map((x) => x.line)).toEqual([0, 0, 1, 1]);
    expect(s[2].quad).toEqual([[0, 0], [40, 0], [40, 40], [0, 40]]);
  });

  it("raises Vision errors and returns nothing for an empty photo", () => {
    expect(() => parseVisionResponse({ responses: [{ error: { message: "bad image" } }] })).toThrow("bad image");
    expect(parseVisionResponse({ responses: [{}] })).toEqual([]);
  });
});

describe("matching Claude's words to OCR symbols", () => {
  const s = parseVisionResponse(vision);

  it("builds bbox, quad and per-character boxes from the picked symbols", () => {
    const m = matchSymbols("出口", [0, 1], s)!;
    expect(m.bbox).toEqual({ x: 100, y: 50, w: 80, h: 42 });
    // one horizontal line: first symbol's left edge to the last one's right edge (follows the tilt)
    expect(m.quad).toEqual([[100, 50], [180, 52], [180, 92], [100, 90]]);
    expect(m.char_boxes.map((c) => c.ch)).toEqual(["出", "口"]);
  });

  it("rejects ids that don't spell the word, repeat, or don't exist", () => {
    expect(matchSymbols("出口", [0, 3], s)).not.toBeNull(); // 出 + the other 口 still spells 出口
    expect(matchSymbols("入口", [0, 1], s)).toBeNull();
    expect(matchSymbols("出口", [0, 0], s)).toBeNull();
    expect(matchSymbols("出口", [0, 9], s)).toBeNull();
    expect(matchSymbols("出口", [], s)).toBeNull();
  });

  it("uses a bounding rectangle for vertical text", () => {
    const vert: OcrSymbol[] = [
      { id: 0, text: "出", quad: [[10, 10], [50, 10], [50, 50], [10, 50]], line: 0 },
      { id: 1, text: "口", quad: [[12, 55], [52, 55], [52, 95], [12, 95]], line: 0 },
    ];
    expect(wordQuad(vert)).toEqual([[10, 10], [52, 10], [52, 95], [10, 95]]);
  });
});

describe("prompting with OCR", () => {
  it("lists symbols by line with ids", () => {
    expect(ocrPrompt(parseVisionResponse(vision))).toBe("0:出 1:口\n2:北 3:口");
    expect(taggingUserPrompt([800, 600], parseVisionResponse(vision))).toContain("symbol_ids");
    expect(taggingUserPrompt([800, 600])).not.toContain("OCR");
  });
});

describe("detectText", () => {
  it("sends the key in a header, not the URL", async () => {
    let seen: { url: string; init?: RequestInit } | undefined;
    const fake = (async (url: string, init?: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify(vision), { status: 200 });
    }) as unknown as typeof fetch;
    const out = await detectText("aGVsbG8=", "k-123", fake);
    expect(out).toHaveLength(4);
    expect(seen!.url).not.toContain("k-123");
    expect((seen!.init!.headers as Record<string, string>)["X-Goog-Api-Key"]).toBe("k-123");
  });

  it("fails without a key", async () => {
    await expect(detectText("x", "")).rejects.toThrow("GOOGLE_VISION_API_KEY");
  });
});
