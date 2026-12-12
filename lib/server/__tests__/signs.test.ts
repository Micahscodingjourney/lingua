import { describe, expect, it } from "vitest";
import { checkSignAnswer, filterFeed, normalizeReading, toFeedItem } from "../signs";

describe("sign feed", () => {
  it("shows only items whose word uses learned characters", () => {
    const items = [
      { id: 1, character_ids: ["kanji-51fa", "kanji-53e3"] },
      { id: 2, character_ids: ["kanji-51fa", "kanji-5272"] },
      { id: 3, character_ids: [] },
    ];
    expect(filterFeed(items, new Set(["kanji-51fa", "kanji-53e3"])).map((i) => i.id)).toEqual([1]);
  });
});

describe("answers", () => {
  const bbox = { x: 100, y: 100, w: 200, h: 100 };
  it("normalizes readings", () => {
    expect(normalizeReading(" デグチ ")).toBe("でぐち");
    expect(checkSignAnswer({ question_type: "reading", bbox, answer: "でぐち" }, { value: "デグチ" })).toBe(true);
  });
  it("checks meaning and find", () => {
    expect(checkSignAnswer({ question_type: "meaning", bbox, answer: "exit" }, { value: "Exit" })).toBe(true);
    expect(checkSignAnswer({ question_type: "find", bbox, answer: "出口" }, { tap: { x: 305, y: 150 } })).toBe(true);
    expect(checkSignAnswer({ question_type: "find", bbox, answer: "出口" }, { tap: { x: 400, y: 150 } })).toBe(false);
  });
});

describe("toFeedItem", () => {
  it("hides the reading, meaning and answer", () => {
    const item = toFeedItem(
      { item_id: "i", sign_id: "s", storage_path: "curated/trains/a.jpg", image_url: null, width: 4032, height: 3024, category: "trains", location: null, license: "own", license_url: null, author: "NI", source_url: null, word_id: 1, word_text: "出口", word_reading: "でぐち", word_meaning: "exit", bbox_x: 1, bbox_y: 2, bbox_w: 3, bbox_h: 4, question_type: "meaning", prompt: null, choices: ["exit", "entrance", "toilet", "ticket"], answer: "exit" },
      "https://signed",
    );
    const json = JSON.stringify(item);
    expect(json).not.toContain("でぐち");
    expect(json).not.toContain('"answer"');
    expect(item.choices.sort()).toEqual(["entrance", "exit", "ticket", "toilet"]);
    expect(item.bbox).toEqual({ x: 1, y: 2, w: 3, h: 4 });
  });
});
