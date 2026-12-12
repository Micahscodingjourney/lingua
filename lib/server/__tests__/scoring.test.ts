import { describe, expect, it } from "vitest";
import { mistakesFromRawStrokes, resample, scoreStroke, scoreTrace, type Point } from "../scoring";

const line = (a: Point, b: Point, n = 10): Point[] => Array.from({ length: n }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / (n - 1), y: a.y + ((b.y - a.y) * i) / (n - 1) }));

describe("scoreTrace", () => {
  it("grades clean, pass and repeat", () => {
    expect(scoreTrace([0, 0, 0])).toMatchObject({ score: 100, grade: "clean" });
    expect(scoreTrace([0, 0, 0, 1])).toMatchObject({ score: 75, grade: "pass" });
    expect(scoreTrace([1, 2, 0])).toMatchObject({ score: 33, grade: "repeat", hintsShown: 1 });
  });
  it("rejects empty input", () => expect(() => scoreTrace([])).toThrow());
});

describe("geometric fallback", () => {
  const expected = line({ x: 100, y: 500 }, { x: 900, y: 500 });
  it("resamples to n points", () => expect(resample(expected, 20)).toHaveLength(20));
  it("accepts a close stroke", () => expect(scoreStroke(line({ x: 120, y: 520 }, { x: 880, y: 490 }), expected).ok).toBe(true));
  it("rejects a reversed stroke as direction", () => expect(scoreStroke([...expected].reverse(), expected).reason).toBe("direction"));
  it("rejects a bent stroke as shape", () => {
    const bent = [...line({ x: 100, y: 500 }, { x: 500, y: 850 }), ...line({ x: 500, y: 850 }, { x: 900, y: 500 })];
    expect(scoreStroke(bent, expected).reason).toBe("shape");
  });
  it("enforces stroke order", () => {
    const s1 = line({ x: 100, y: 300 }, { x: 900, y: 300 });
    const s2 = line({ x: 500, y: 100 }, { x: 500, y: 900 });
    // Drew stroke 2 first (miss on stroke 1), then 1, then 2.
    expect(mistakesFromRawStrokes([s2, s1, s2], [s1, s2])).toEqual([1, 0]);
    expect(mistakesFromRawStrokes([s1], [s1, s2])).toEqual([0, 1]);
  });
});
