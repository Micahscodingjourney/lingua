import { describe, expect, it } from "vitest";
import { FULL_VIEW, quadBounds, unionBox, zoomTo } from "../zoom";

const W = 4000;
const H = 3000;

/** The box must sit fully inside the shown window. */
function contains(win: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) {
  const e = 1e-9;
  return b.x >= win.x - e && b.y >= win.y - e && b.x + b.w <= win.x + win.w + e && b.y + b.h <= win.y + win.h + e;
}

describe("zoomTo", () => {
  it("zooms into a small menu word and keeps it in view", () => {
    const box = { x: 0.6, y: 0.7, w: 0.05, h: 0.02 };
    const v = zoomTo(box, W, H);
    expect(v.scale).toBeGreaterThan(2);
    expect(contains(v.window, box)).toBe(true);
    // window keeps the photo's aspect ratio
    expect((v.window.w * W) / (v.window.h * H)).toBeCloseTo(W / H, 6);
  });

  it("caps the zoom so tiny text still shows context", () => {
    const v = zoomTo({ x: 0.5, y: 0.5, w: 0.002, h: 0.002 }, W, H);
    expect(v.scale).toBeLessThanOrEqual(4 + 1e-9);
    expect(v.window.h * H).toBeGreaterThanOrEqual(0.25 * H - 1e-6);
  });

  it("clamps the window to the photo edges", () => {
    const box = { x: 0.95, y: 0.96, w: 0.04, h: 0.03 };
    const v = zoomTo(box, W, H);
    expect(v.window.x + v.window.w).toBeLessThanOrEqual(1 + 1e-9);
    expect(v.window.y + v.window.h).toBeLessThanOrEqual(1 + 1e-9);
    expect(v.window.x).toBeGreaterThanOrEqual(0);
    expect(contains(v.window, box)).toBe(true);
  });

  it("shows the whole photo for a word that already fills it", () => {
    const v = zoomTo({ x: 0.05, y: 0.1, w: 0.9, h: 0.8 }, W, H);
    expect(v).toEqual(FULL_VIEW);
  });

  it("translates so the window's corner lands at the stage origin", () => {
    const v = zoomTo({ x: 0.2, y: 0.3, w: 0.05, h: 0.03 }, W, H);
    expect(v.x + v.window.x * v.scale).toBeCloseTo(0, 9);
    expect(v.y + v.window.y * v.scale).toBeCloseTo(0, 9);
  });

  it("handles tall vertical text on a portrait photo", () => {
    const box = { x: 0.45, y: 0.1, w: 0.06, h: 0.5 };
    const v = zoomTo(box, 3000, 4000);
    expect(contains(v.window, box)).toBe(true);
    expect(v.scale).toBeGreaterThan(1);
  });
});

describe("box helpers", () => {
  it("unions boxes and bounds quads", () => {
    const u = unionBox([{ x: 0.1, y: 0.2, w: 0.1, h: 0.1 }, { x: 0.3, y: 0.1, w: 0.1, h: 0.1 }]);
    expect([u.x, u.y, u.w, u.h].map((n) => +n.toFixed(6))).toEqual([0.1, 0.1, 0.3, 0.2]);
    const q = quadBounds([[0.1, 0.2], [0.3, 0.25], [0.28, 0.4], [0.08, 0.35]]);
    expect([q.x, q.y, q.w, q.h].map((n) => +n.toFixed(6))).toEqual([0.08, 0.2, 0.22, 0.2]);
  });
});
