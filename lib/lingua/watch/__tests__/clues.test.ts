import { describe, expect, it } from "vitest";
import { choicesFor, cluesFor } from "../clues";
import type { WatchLine, WatchWord } from "../types";

describe("clues on a blank", () => {
  it("gives a new word its meaning and first beat", () => {
    expect(cluesFor("start", 0, 4)).toEqual({ meaning: true, beats: 1 });
  });
  it("gives a word you met its meaning, and a word you said nothing", () => {
    expect(cluesFor("meaning", 0, 4)).toEqual({ meaning: true, beats: 0 });
    expect(cluesFor("none", 0, 4)).toEqual({ meaning: false, beats: 0 });
  });
  it("gives a little more each time, but leaves something to say", () => {
    expect([1, 2, 3, 9].map((help) => cluesFor("none", help, 4))).toEqual([
      { meaning: true, beats: 0 },
      { meaning: true, beats: 1 },
      { meaning: true, beats: 2 },
      { meaning: true, beats: 3 },
    ]);
  });
});

describe("choices", () => {
  const w = (text: string, reading: string, meaning: string): WatchWord => ({ text, reading, meaning, base: text });
  const line = (start: number, ...words: WatchWord[]): WatchLine => ({ start, end: start + 1000, words });
  const park = w("公園", "こうえん", "park");
  const lines = [
    line(0, w("学校", "がっこう", "school"), w("犬", "いぬ", "dog")),
    line(3000, park, w("友達", "ともだち", "friend")),
    line(6000, park, w("先生", "せんせい", "teacher")),
    line(9000, w("公演", "こうえん", "performance")),
  ];

  it("offers the word among others of a similar length, all different", () => {
    const choices = choicesFor(lines, 1, 0);
    expect(choices).toHaveLength(4);
    expect(choices.filter((c) => c.base === "公園")).toHaveLength(1);
    expect(new Set(choices.map((c) => c.reading)).size).toBe(4);
    expect(choices.map((c) => c.base)).toEqual(expect.arrayContaining(["学校", "先生"]));
  });
  it("never offers another word that sounds the same", () => {
    expect(choicesFor(lines, 1, 0).map((c) => c.base)).not.toContain("公演");
  });
  it("stays the same when asked again", () => {
    expect(choicesFor(lines, 1, 0)).toEqual(choicesFor(lines, 1, 0));
  });
  it("fills up from common words when the script is short", () => {
    expect(choicesFor([line(3000, park)], 0, 0)).toHaveLength(4);
  });
});
