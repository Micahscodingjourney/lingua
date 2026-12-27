import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getScene, isSceneId, SCENE_IDS, sceneTiming } from "../scenes";
import { SCRIPTS } from "../scenes/scripts";
import { weave } from "../weave";

const KANJI = /[㐀-鿿々]/;
const KANA = /^[ぁ-ゖァ-ヺー]+$/;

describe.each(SCENE_IDS)("the scene %s", (id) => {
  const scene = getScene(id);
  const { lines, durationMs } = sceneTiming(id);

  it("has a time for every line, in order, inside the recording", () => {
    expect(lines).toHaveLength(SCRIPTS[id].lines.length);
    let before = 0;
    for (const { start, end, beats } of lines) {
      expect(start).toBeGreaterThan(before);
      expect(end).toBeGreaterThan(start);
      expect(beats.length).toBeGreaterThan(0);
      expect(beats[0]).toBeGreaterThanOrEqual(start);
      expect(beats[beats.length - 1]).toBeLessThan(end);
      expect([...beats].sort((a, b) => a - b)).toEqual(beats);
      before = end;
    }
    expect(durationMs).toBeGreaterThan(before);
  });

  it("gives every kanji word a reading, and only kana as readings", () => {
    for (const line of scene.film)
      for (const w of line.words) {
        if (KANJI.test(w.text)) expect(w.reading, w.text).toBeTruthy();
        if (w.reading) expect(w.reading, w.text).toMatch(KANA);
      }
  });

  it("says in English what every line means", () => {
    for (const line of scene.film) {
      expect(line.en).toMatch(/[.!?]$/);
      for (const w of line.words) if (w.base) expect(w.meaning, w.text).toBeTruthy();
    }
  });

  it("offers words to say, but never in the first line", () => {
    const plans = weave(scene.film, new Map(), { pace: "join" });
    const asked = plans.flatMap((p, i) => (p.treatments.includes("say") ? [i] : []));
    expect(asked.length).toBeGreaterThanOrEqual(3);
    expect(asked[0]).toBeGreaterThan(0);
  });

  it("has its sound where the player looks for it", () => {
    const file = `public${scene.audio}`;
    expect(existsSync(file)).toBe(true);
    // 64 kbit a second.
    expect(statSync(file).size / 8).toBeCloseTo(durationMs, -3);
  });
});

describe("the list of scenes", () => {
  it("knows its own ids and leads from one to the next", () => {
    expect(isSceneId("park")).toBe(true);
    expect(isSceneId("aaaaaaaaaaa")).toBe(false);
    expect(SCENE_IDS.map((id) => getScene(id).next)).toEqual(["konbini", "train", null]);
  });
  it("uses every line's id once", () => {
    const ids = SCENE_IDS.flatMap((id) => SCRIPTS[id].lines.map((l) => l.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});
