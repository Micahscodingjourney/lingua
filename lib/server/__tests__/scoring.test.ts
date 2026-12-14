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
  it("rejects non-integer or negative entries", () => {
    expect(() => scoreTrace([-1, 0])).toThrow();
    expect(() => scoreTrace([0.5, 0])).toThrow();
    expect(() => scoreTrace([NaN])).toThrow();
  });
  it("grades clean only when every stroke is clean", () => {
    const many = Array(200).fill(0);
    many[0] = 1;
    expect(scoreTrace(many)).toMatchObject({ score: 100, grade: "pass" });
  });
});

describe("geometric fallback", () => {
  const expected = line({ x: 100, y: 500 }, { x: 900, y: 500 });
  it("resamples to n points", () => expect(resample(expected, 20)).toHaveLength(20));
  it("accepts a close stroke", () => expect(scoreStroke(line({ x: 120, y: 520 }, { x: 880, y: 490 }), expected).ok).toBe(true));
  it("rejects a reversed stroke as direction", () => expect(scoreStroke([...expected].reverse(), expected).reason).toBe("direction"));
  it("rejects a reversed short stroke (dot)", () => {
    const dot = [{ x: 500, y: 500 }, { x: 560, y: 420 }, { x: 580, y: 400 }];
    expect(scoreStroke(resample(dot).reverse(), dot).ok).toBe(false);
    expect(scoreStroke(resample(dot), dot).ok).toBe(true);
    const offset = dot.map((p) => ({ x: p.x + 40, y: p.y + 30 }));
    expect(scoreStroke(offset, dot).ok).toBe(true);
    const short = line({ x: 400, y: 400 }, { x: 500, y: 400 });
    expect(scoreStroke([...short].reverse(), short).reason).toBe("direction");
  });
  it("rejects a zig-zag scribble over a short stroke", () => {
    const short = line({ x: 400, y: 500 }, { x: 600, y: 500 });
    const zigzag: Point[] = [];
    for (let i = 0; i <= 20; i++) zigzag.push({ x: 400 + i * 10, y: 500 + (i % 2 ? 60 : -60) });
    expect(scoreStroke(zigzag, short).ok).toBe(false);
    const wobble = Array.from({ length: 21 }, (_, i) => ({ x: 400 + i * 10, y: 500 + (i % 2 ? 8 : -8) }));
    expect(scoreStroke(wobble, short).ok).toBe(true);
  });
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
