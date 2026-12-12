import { describe, expect, it } from "vitest";
import { checkSignAnswer, filterFeed, normalizeReading } from "../signs";

describe("sign feed", () => {
  it("shows only items whose word uses learned characters", () => {
    const items = [
      { id: 1, word: { character_ids: [10, 11] } },
      { id: 2, word: { character_ids: [10, 99] } },
      { id: 3, word: { character_ids: [] } },
    ];
    expect(filterFeed(items, new Set([10, 11])).map((i) => i.id)).toEqual([1]);
  });
});

describe("answers", () => {
  const word = { text: "出口", reading: "でぐち", meaning: "exit", character_ids: [1, 2] };
  const bbox = { x: 100, y: 100, w: 200, h: 100 };
  it("normalizes readings", () => {
    expect(normalizeReading(" デグチ ")).toBe("でぐち");
    expect(checkSignAnswer({ question_type: "reading", bbox, answer: null, word }, { value: "デグチ" })).toBe(true);
  });
  it("checks meaning and find", () => {
    expect(checkSignAnswer({ question_type: "meaning", bbox, answer: "exit", word }, { value: "Exit" })).toBe(true);
    expect(checkSignAnswer({ question_type: "find", bbox, answer: null, word }, { tap: { x: 305, y: 150 } })).toBe(true);
    expect(checkSignAnswer({ question_type: "find", bbox, answer: null, word }, { tap: { x: 400, y: 150 } })).toBe(false);
  });
});
