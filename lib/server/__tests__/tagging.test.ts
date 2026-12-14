import { describe, expect, it } from "vitest";
import { linkCharacters, resizedSize, scaleBBox, suggestTags, TaggingRefusedError } from "../tagging";

describe("tagging helpers", () => {
  it("links words to characters with combos winning", () => {
    const map = new Map([["き", "c1"], ["ゃ", "c2"], ["きゃ", "c3"], ["出", "c4"], ["口", "c5"], ["ラ", "c6"], ["ー", "c7"], ["メ", "c8"], ["ン", "c9"]]);
    expect(linkCharacters("きゃ", map).character_ids).toEqual(["c3"]);
    expect(linkCharacters("出口", map)).toEqual({ character_ids: ["c4", "c5"], missing: [] });
    expect(linkCharacters("ラーメン", map).character_ids).toEqual(["c6", "c7", "c8", "c9"]);
    expect(linkCharacters("割引", map).missing).toEqual(["割", "引"]);
    expect(linkCharacters("きっ", map)).toEqual({ character_ids: ["c1"], missing: [] });
  });
  it("computes Claude's resized size and scales boxes back", () => {
    expect(resizedSize(1000, 800)).toEqual([1000, 800]);
    const [w, h] = resizedSize(4032, 3024);
    expect(Math.ceil(w / 28) * Math.ceil(h / 28)).toBeLessThanOrEqual(4784);
    expect(w / h).toBeCloseTo(4 / 3, 1);
    const b = scaleBBox({ x: 10, y: 10, w: 100, h: 50 }, [4032, 3024], [w, h]);
    expect(b.x).toBe(Math.round(10 * (4032 / w)));
  });
});

describe("tagging edge cases", () => {
  const map = new Map([["ラ", "k1"], ["ー", "k2"], ["メ", "k3"], ["ン", "k4"], ["株", "kanji-682a"]]);
  it("ignores punctuation that NFKC turns into ASCII", () => {
    expect(linkCharacters("ラーメン～", map)).toEqual({ character_ids: ["k1", "k2", "k3", "k4"], missing: [] });
    expect(linkCharacters("㈱", map)).toEqual({ character_ids: ["kanji-682a"], missing: [] });
    expect(linkCharacters("①ラ", map).missing).toEqual([]);
  });
  it("sizes a 4032x3024 phone photo and a 1x1 image", () => {
    const [w, h] = resizedSize(4032, 3024);
    expect(w).toBeLessThanOrEqual(2576);
    expect(Math.ceil(w / 28) * Math.ceil(h / 28)).toBeLessThanOrEqual(4784);
    expect(resizedSize(1, 1)).toEqual([1, 1]);
    const back = scaleBBox({ x: w - 10, y: h - 10, w: 10, h: 10 }, [4032, 3024], [w, h]);
    expect(back.x + back.w).toBeLessThanOrEqual(4032 + 1);
    expect(back.y + back.h).toBeLessThanOrEqual(3024 + 1);
  });
  it("clamps boxes past the right and bottom edges", () => {
    const b = scaleBBox({ x: 90, y: 90, w: 50, h: 50 }, [200, 200], [100, 100]);
    expect(b).toEqual({ x: 180, y: 180, w: 20, h: 20 });
  });
  it("throws TaggingRefusedError on a refusal", async () => {
    const client = { beta: { messages: { parse: async () => ({ stop_reason: "refusal", stop_details: { explanation: "no" }, model: "claude-opus-5-5", parsed_output: null }) } } };
    await expect(
      suggestTags({ base64: "", mediaType: "image/jpeg", width: 10, height: 10 }, client as never),
    ).rejects.toBeInstanceOf(TaggingRefusedError);
  });
  it("reports the model that answered", async () => {
    const parsed = { full_text: "出口", category: "trains", contains_faces_or_plates: false, words: [] };
    const client = { beta: { messages: { parse: async () => ({ stop_reason: "end_turn", model: "claude-opus-4-8", parsed_output: parsed }) } } };
    const out = await suggestTags({ base64: "", mediaType: "image/jpeg", width: 10, height: 10 }, client as never);
    expect(out.model).toBe("claude-opus-4-8");
  });
});
