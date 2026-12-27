import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Choreography, REST } from "@/components/lingua/watch/stage/choreography";
import { PLAYS } from "@/components/lingua/watch/stage/plays";
import { SCENE_IDS, sceneTiming } from "@/lib/lingua/watch/scenes";
import { SCRIPTS } from "@/lib/lingua/watch/scenes/scripts";

const plan = () => new Choreography({ i: { x: 100 }, a: {} }, SCRIPTS.park, sceneTiming("park"));

describe("choreography", () => {
  it("stands still until the first move, then goes and stays", () => {
    const p = plan().move("i", 1000, 500, { x: 300 }, "linear");
    expect([0, 1000, 1250, 1500, 9000].map((t) => p.pose("i", t).x)).toEqual([100, 100, 200, 300, 300]);
    expect(p.pose("a", 1250)).toEqual({ ...REST });
  });

  it("starts a move from wherever the last one had got to", () => {
    const p = plan().move("i", 0, 1000, { x: 300 }, "linear").move("i", 500, 100, { x: 0 }, "linear");
    expect(p.pose("i", 500).x).toBe(200);
    expect(p.pose("i", 550).x).toBe(100);
  });

  it("can leave out the way between two places", () => {
    const p = plan().move("i", 1000, 500, { x: 300 });
    expect(p.pose("i", 999, true).x).toBe(100);
    expect(p.pose("i", 1000, true).x).toBe(300);
  });

  it("refuses moves in the wrong order, which would be lost", () => {
    expect(() => plan().move("i", 1000, 10, { x: 1 }).move("i", 500, 10, { x: 2 })).toThrow(/before its last move/);
  });

  it("comes down where it jumped from", () => {
    const p = plan().move("i", 0, 1, { y: 700 }).jump("i", 100, 400, 80);
    expect(p.pose("i", 280).y).toBeCloseTo(620, 0);
    expect(p.pose("i", 500).y).toBe(700);
  });

  it("opens the mouth of whoever speaks, and nobody else's", () => {
    const p = plan();
    const { start, end } = sceneTiming("park").lines[0];
    const times = Array.from({ length: 60 }, (_, i) => start + ((end - start) * i) / 60);
    expect(Math.max(...times.map((t) => p.mouth("i", t)))).toBeGreaterThan(0.8);
    expect(times.every((t) => p.mouth("a", t) === 0)).toBe(true);
    expect(p.mouth("i", start - 500)).toBe(0);
  });
});

describe.each(SCENE_IDS)("the stage of %s", (id) => {
  const { plan, Set } = PLAYS[id];
  const drawn = [...renderToStaticMarkup(createElement(Set)).matchAll(/data-part="([^"]+)"/g)].map((m) => m[1]);
  const theatre = ["opening", "closing", "curtainL", "curtainR"];

  it("draws every thing that moves, once", () => {
    const cast = Object.keys(plan.cast).filter((n) => !theatre.includes(n));
    expect(cast.filter((n) => !drawn.includes(n))).toEqual([]);
    expect(drawn.filter((n, i) => drawn.indexOf(n) !== i)).toEqual([]);
  });

  it("only moves things it knows, and never loses one", () => {
    for (let t = 0; t <= plan.over; t += 97)
      for (const name of Object.keys(plan.cast)) for (const [key, v] of Object.entries(plan.pose(name, t))) expect(Number.isFinite(v), `${name}.${key} at ${t}`).toBe(true);
    expect(plan.moved().filter((n) => !(n in plan.cast))).toEqual([]);
  });

  it("opens the curtain before the first word and closes it after the last", () => {
    const { lines } = sceneTiming(id);
    expect(plan.pose("curtainL", lines[0].start).wide).toBeLessThan(0.2);
    expect(plan.pose("curtainL", lines[lines.length - 1].end).wide).toBeLessThan(0.2);
    expect(plan.pose("curtainL", plan.over).wide).toBe(1);
    expect(plan.pose("closing", plan.over).y).toBe(0);
  });
});
