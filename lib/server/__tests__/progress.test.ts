import { describe, expect, it } from "vitest";
import { applyActivity, computeProgress, displayStreak, localDate, type ModuleInfo } from "../progress";

const mods: ModuleInfo[] = [
  { id: 1, script: "hiragana", tier: null, order: 1, character_ids: [1, 2, 3, 4, 5] },
  { id: 2, script: "hiragana", tier: null, order: 2, character_ids: [6, 7, 8, 9, 10] },
  { id: 3, script: "hiragana", tier: null, order: 3, character_ids: [11, 12, 13, 14, 15] },
  { id: 4, script: "katakana", tier: null, order: 1, character_ids: [21, 22, 23, 24, 25] },
  { id: 5, script: "kanji", tier: "N5", order: 1, character_ids: [31, 32, 33, 34, 35] },
];

describe("unlocks", () => {
  it("only the first module is open for a new learner", () => {
    const p = computeProgress(mods, new Set());
    expect(p.modules.map((m) => m.unlocked)).toEqual([true, false, false, false, false]);
    expect(p.signQuizUnlocked).toBe(false);
  });
  it("opens the next module at 80% learned", () => {
    expect(computeProgress(mods, new Set([1, 2, 3])).modules[1].unlocked).toBe(false);
    expect(computeProgress(mods, new Set([1, 2, 3, 4])).modules[1].unlocked).toBe(true);
  });
  it("needs 80% of the whole previous stage for the next stage", () => {
    // Module 3 is 80% learned, but hiragana as a whole is not.
    const p = computeProgress(mods, new Set([1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14]));
    expect(p.stages.hiragana.learnedRatio).toBe(0.8);
    expect(p.modules[3].unlocked).toBe(true);
    const q = computeProgress(mods, new Set([1, 2, 3, 4, 6, 7, 8, 9, 11]));
    expect(q.modules[3].unlocked).toBe(false);
  });
  it("opens the sign quiz once katakana is 80% learned", () => {
    const all = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 21, 22, 23, 24]);
    const p = computeProgress(mods, all);
    expect(p.signQuizUnlocked).toBe(true);
    expect(p.modules[4].unlocked).toBe(true);
  });
  it("placement skips earlier stages", () => {
    const p = computeProgress(mods, new Set(), "N5");
    expect(p.modules.every((m) => m.unlocked)).toBe(true);
    expect(p.signQuizUnlocked).toBe(true);
  });
  it("marks every third module as a checkpoint", () => {
    expect(computeProgress(mods, new Set()).modules.map((m) => m.isCheckpoint)).toEqual([false, false, true, false, false]);
  });
});

describe("streaks", () => {
  const tz = "Asia/Tokyo";
  it("uses the learner's local day", () => {
    expect(localDate(new Date("2026-12-12T16:00:00Z"), tz)).toBe("2026-12-13");
  });
  it("counts consecutive days, ignores same-day repeats, resets after a gap", () => {
    let s = { streak: 0, longest_streak: 0, last_active_date: null as string | null };
    s = applyActivity(s, new Date("2026-12-12T01:00:00Z"), tz);
    expect(s.streak).toBe(1);
    const same = applyActivity(s, new Date("2026-12-12T05:00:00Z"), tz);
    expect(same).toMatchObject({ streak: 1, bonusXp: 0, newDay: false });
    s = applyActivity(s, new Date("2026-12-13T01:00:00Z"), tz);
    expect(s.streak).toBe(2);
    s = applyActivity(s, new Date("2026-12-16T01:00:00Z"), tz);
    expect(s).toMatchObject({ streak: 1, longest_streak: 2 });
  });
  it("shows a lapsed streak as 0", () => {
    const s = { streak: 5, longest_streak: 5, last_active_date: "2026-12-10" };
    expect(displayStreak(s, new Date("2026-12-11T12:00:00Z"))).toBe(5);
    expect(displayStreak(s, new Date("2026-12-12T12:00:00Z"))).toBe(0);
  });
});
