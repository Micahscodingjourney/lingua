import { describe, expect, it } from "vitest";
import { combineResults } from "../combine";
import { gradeFor, type TraceResult } from "../types";

const part = (char: string, mistakes: number[]): TraceResult => {
  const firstTry = mistakes.filter((m) => m === 0).length;
  const score = firstTry / mistakes.length;
  return { char, totalStrokes: mistakes.length, firstTryStrokes: firstTry, totalMistakes: mistakes.reduce((a, b) => a + b, 0), mistakesPerStroke: mistakes, score, grade: gradeFor(score), mode: "trace", durationMs: 1000 };
};

describe("combineResults", () => {
  it("concatenates mistakes in glyph order, as the backend expects for combos", () => {
    const r = combineResults("きゃ", [part("き", [0, 0, 1, 0]), part("ゃ", [0, 2, 0])]);
    expect(r.char).toBe("きゃ");
    expect(r.mistakesPerStroke).toEqual([0, 0, 1, 0, 0, 2, 0]);
    expect(r.totalStrokes).toBe(7);
    expect(r.firstTryStrokes).toBe(5);
    expect(r.totalMistakes).toBe(3);
    expect(r.durationMs).toBe(2000);
  });

  it("grades the whole word, not the last glyph", () => {
    expect(combineResults("ファ", [part("フ", [0]), part("ァ", [0, 0])]).grade).toBe("clean");
    expect(combineResults("出口", [part("出", [1, 1, 0, 0, 0]), part("口", [0, 0, 0])]).grade).toBe("pass"); // 6/8
    expect(combineResults("出口", [part("出", [1, 1, 1, 0, 0]), part("口", [0, 0, 1])]).grade).toBe("repeat"); // 4/8
  });

  it("gives score 0 for no parts", () => {
    expect(combineResults("", []).score).toBe(0);
  });
});
