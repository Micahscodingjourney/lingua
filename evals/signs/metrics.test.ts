import { describe, expect, it } from "vitest";
import { cer, iou, matchWords, scorePhoto, summarizeEval, toHiragana, type Label, type Word } from "./metrics.mts";

const w = (text: string, reading: string, x: number, y = 0, ww = 100, h = 50): Word => ({
  text, reading, meaning: "", bbox: { x, y, w: ww, h },
});

const label: Label = {
  id: "station-01",
  file: "station-01.jpg",
  width: 1000,
  height: 600,
  category: "trains",
  full_text: "北口\n出口",
  words: [w("北口", "きたぐち", 0), w("出口", "でぐち", 200)],
};

describe("text metrics", () => {
  it("CER ignores line breaks and full-width spacing", () => {
    expect(cer("北口\n出口", "北口　出口")).toBe(0);
    expect(cer("出口", "入口")).toBe(0.5);
    expect(cer("", "")).toBe(0);
  });

  it("readings compare in hiragana", () => {
    expect(toHiragana("ラーメン")).toBe("らーめん");
    expect(toHiragana("ﾃﾞｸﾞﾁ")).toBe("でぐち");
  });
});

describe("iou", () => {
  it("is 1 for the same box, 0 for disjoint, 1/3 for a half shift", () => {
    const a = { x: 0, y: 0, w: 100, h: 100 };
    expect(iou(a, a)).toBe(1);
    expect(iou(a, { x: 200, y: 0, w: 100, h: 100 })).toBe(0);
    expect(iou(a, { x: 50, y: 0, w: 100, h: 100 })).toBeCloseTo(1 / 3);
  });
});

describe("matchWords", () => {
  it("matches by text and best overlap, each word once", () => {
    const { matches, missed, extra } = matchWords(label.words, [w("出口", "でぐち", 210), w("出口", "でぐち", 600), w("営業中", "えいぎょうちゅう", 0, 300)]);
    expect(matches.map((m) => m.label.text)).toEqual(["出口"]);
    expect(missed.map((x) => x.text)).toEqual(["北口"]);
    expect(extra.map((x) => x.text).sort()).toEqual(["出口", "営業中"].sort());
  });
});

describe("scorePhoto and summarizeEval", () => {
  it("scores a perfect prediction as perfect", () => {
    const s = scorePhoto(label, { full_text: label.full_text, category: "trains", words: label.words });
    expect(s).toMatchObject({ cer: 0, categoryOk: true, wordRecall: 1, wordPrecision: 1, meanIou: 1, boxHitRate: 1, readingAccuracy: 1 });
  });

  it("flags a wrong reading and a loose box", () => {
    const s = scorePhoto(label, {
      full_text: "北口出口",
      category: "streets",
      words: [w("北口", "ほくこう", 0), w("出口", "でぐち", 200, 0, 300, 150)],
    });
    expect(s.categoryOk).toBe(false);
    expect(s.readingAccuracy).toBe(0.5);
    expect(s.wrongReadings).toEqual([{ text: "北口", expected: "きたぐち", got: "ほくこう" }]);
    expect(s.boxHitRate).toBe(0.5);
  });

  it("pools word metrics across photos", () => {
    const { summary } = summarizeEval([label, { ...label, id: "b" }], [
      { full_text: label.full_text, category: "trains", words: label.words },
      { full_text: "", category: "trains", words: [] },
    ]);
    expect(summary.wordRecall).toBe(0.5);
    expect(summary.wordPrecision).toBe(1);
    expect(summary.meanCer).toBe(0.5);
  });
});
