import { describe, expect, it } from "vitest";
import { linkCharacters, resizedSize, scaleBBox } from "../tagging";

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
