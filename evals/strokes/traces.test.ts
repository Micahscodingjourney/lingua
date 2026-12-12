import { describe, expect, it } from "vitest";
import { makeAttempt, pathLength, resample, rng, summarize, toPts, type CharData } from "./traces.mts";

const L: CharData = {
  strokes: ["", ""],
  medians: [
    [[100, 700], [900, 700]], // left to right
    [[500, 900], [500, 100]], // top to bottom
  ],
};

describe("trace generator", () => {
  it("rng is deterministic per seed", () => {
    const a = rng(7), b = rng(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("resample keeps endpoints and spaces points evenly", () => {
    const pts = resample(toPts(L.medians[0]), 9);
    expect(pts).toHaveLength(9);
    expect(pts[0]).toEqual({ x: 100, y: 700 });
    expect(pts[8].x).toBeCloseTo(900);
    expect(pts[4].x).toBeCloseTo(500);
  });

  it("clean stays near the median, reversed flips direction", () => {
    const clean = makeAttempt(L, 0, "clean", 1)!;
    expect(Math.abs(clean[0].x - 100)).toBeLessThan(40);
    const rev = makeAttempt(L, 0, "reversed", 1)!;
    expect(rev[0].x).toBeCloseTo(900);
    expect(rev.at(-1)!.x).toBeCloseTo(100);
  });

  it("wrong-order draws the next stroke and has none for the last", () => {
    const w = makeAttempt(L, 0, "wrong-order", 1)!;
    expect(w[0]).toEqual({ x: 500, y: 900 });
    expect(makeAttempt(L, 1, "wrong-order", 1)).toBeNull();
  });

  it("shifted keeps length but moves 350 units on each axis", () => {
    const base = resample(toPts(L.medians[0]), 24);
    const s = makeAttempt(L, 0, "shifted", 1)!;
    expect(pathLength(s)).toBeCloseTo(pathLength(base));
    expect(Math.abs(s[0].x - base[0].x)).toBe(350);
  });
});

describe("summarize", () => {
  it("computes false reject and false accept separately", () => {
    const s = summarize([
      { char: "a", stroke: 0, kind: "clean", expected: true, accepted: true },
      { char: "a", stroke: 1, kind: "clean", expected: true, accepted: false },
      { char: "a", stroke: 0, kind: "reversed", expected: false, accepted: false },
      { char: "a", stroke: 1, kind: "reversed", expected: false, accepted: false },
      { char: "a", stroke: 0, kind: "scribble", expected: false, accepted: true },
    ]);
    expect(s.falseRejectRate).toBe(0.5);
    expect(s.falseAcceptRate).toBeCloseTo(1 / 3);
    expect(s.worst).toHaveLength(2);
  });
});
