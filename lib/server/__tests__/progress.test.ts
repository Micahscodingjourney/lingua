import { describe, expect, it } from "vitest";
import { applyActivity, computeProgress, displayStreak, localDate, type ModuleInfo, type StreakState } from "../progress";

const mods: ModuleInfo[] = [
  { id: "m1", script: "hiragana", tier: "hiragana", order: 1, character_ids: ["c1", "c2", "c3", "c4", "c5"] },
  { id: "m2", script: "hiragana", tier: "hiragana", order: 2, character_ids: ["c6", "c7", "c8", "c9", "c10"] },
  { id: "m3", script: "hiragana", tier: "hiragana", order: 3, character_ids: ["c11", "c12", "c13", "c14", "c15"] },
  { id: "m4", script: "katakana", tier: "katakana", order: 1, character_ids: ["c21", "c22", "c23", "c24", "c25"] },
  { id: "m5", script: "kanji", tier: "N5", order: 1, character_ids: ["c31", "c32", "c33", "c34", "c35"] },
];

describe("unlocks", () => {
  it("only the first module is open for a new learner", () => {
    const p = computeProgress(mods, new Set());
    expect(p.modules.map((m) => m.unlocked)).toEqual([true, false, false, false, false]);
    expect(p.signQuizUnlocked).toBe(false);
  });
  it("opens the next module at 80% learned", () => {
    expect(computeProgress(mods, new Set(["c1", "c2", "c3"])).modules[1].unlocked).toBe(false);
    expect(computeProgress(mods, new Set(["c1", "c2", "c3", "c4"])).modules[1].unlocked).toBe(true);
  });
  it("needs 80% of the whole previous stage for the next stage", () => {
    // Module 3 is 80% learned, but hiragana as a whole is not.
    const p = computeProgress(mods, new Set(["c1", "c2", "c3", "c4", "c6", "c7", "c8", "c9", "c11", "c12", "c13", "c14"]));
    expect(p.stages.hiragana.learnedRatio).toBe(0.8);
    expect(p.modules[3].unlocked).toBe(true);
    const q = computeProgress(mods, new Set(["c1", "c2", "c3", "c4", "c6", "c7", "c8", "c9", "c11"]));
    expect(q.modules[3].unlocked).toBe(false);
  });
  it("opens the sign quiz once katakana is 80% learned", () => {
    const all = new Set(["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "c11", "c12", "c13", "c14", "c15", "c21", "c22", "c23", "c24"]);
    const p = computeProgress(mods, all);
    expect(p.signQuizUnlocked).toBe(true);
    expect(p.modules[4].unlocked).toBe(true);
  });
  it("placement skips earlier stages", () => {
    const p = computeProgress(mods, new Set(), "N5");
    expect(p.modules.every((m) => m.unlocked)).toBe(true);
    expect(p.signQuizUnlocked).toBe(true);
  });
  it("an empty module doesn't block the next one", () => {
    const withEmpty: ModuleInfo[] = [
      { id: "a", script: "hiragana", tier: "hiragana", order: 1, character_ids: ["c1"] },
      { id: "b", script: "hiragana", tier: "hiragana", order: 2, character_ids: [] },
      { id: "c", script: "hiragana", tier: "hiragana", order: 3, character_ids: ["c2"] },
    ];
    expect(computeProgress(withEmpty, new Set(["c1"])).modules.map((m) => m.unlocked)).toEqual([true, true, true]);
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
  it("ignores a time zone moving backward a day", () => {
    const s = { streak: 12, longest_streak: 12, last_active_date: "2027-01-06" };
    const la = applyActivity(s, new Date("2027-01-06T03:00:00Z"), "America/Los_Angeles"); // Jan 5 in LA
    expect(la).toMatchObject({ streak: 12, last_active_date: "2027-01-06", bonusXp: 0, newDay: false });
  });
  it("shows a lapsed streak as 0", () => {
    const s = { streak: 5, longest_streak: 5, last_active_date: "2026-12-10" };
    expect(displayStreak(s, new Date("2026-12-11T12:00:00Z"))).toBe(5);
    expect(displayStreak(s, new Date("2026-12-12T12:00:00Z"))).toBe(0);
  });
});

describe("more unlock and streak edges", () => {
  const ids = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${i}`);
  const path: ModuleInfo[] = [
    { id: "h1", script: "hiragana", tier: "hiragana", order: 1, character_ids: ids("h1-", 5) },
    { id: "h2", script: "hiragana", tier: "hiragana", order: 2, character_ids: ids("h2-", 5) },
    { id: "k1", script: "katakana", tier: "katakana", order: 3, character_ids: ids("k1-", 5) },
    { id: "k2", script: "katakana", tier: "katakana", order: 4, character_ids: ids("k2-", 5) },
    { id: "k3", script: "katakana", tier: "katakana", order: 5, character_ids: ids("k3-", 5) },
    { id: "n5a", script: "kanji", tier: "N5", order: 6, character_ids: ids("n5a-", 5) },
    { id: "n4a", script: "kanji", tier: "N4", order: 7, character_ids: ids("n4a-", 5) },
    { id: "n4b", script: "kanji", tier: "N4", order: 8, character_ids: ids("n4b-", 5) },
  ];
  const unlocked = (learned: string[], tier?: "N4") =>
    Object.fromEntries(computeProgress(path, new Set(learned), tier).modules.map((m) => [m.id, m.unlocked]));

  it("unlocks at exactly 80%", () => {
    expect(unlocked(ids("h1-", 4)).h2).toBe(true);
    expect(unlocked(ids("h1-", 3)).h2).toBe(false);
  });
  it("placement at N4 opens earlier stages and the first N4 module only", () => {
    expect(unlocked([], "N4")).toMatchObject({ h1: true, h2: true, k1: true, k3: true, n5a: true, n4a: true, n4b: false });
  });
  it("opens the sign quiz at 80% of katakana, not 79%", () => {
    // 15 katakana characters: 12 is 80%, 11 is 73%.
    const kata = [...ids("k1-", 5), ...ids("k2-", 5), ...ids("k3-", 5)];
    const kana = [...ids("h1-", 5), ...ids("h2-", 5)];
    expect(computeProgress(path, new Set([...kana, ...kata.slice(0, 12)])).signQuizUnlocked).toBe(true);
    expect(computeProgress(path, new Set([...kana, ...kata.slice(0, 11)])).signQuizUnlocked).toBe(false);
  });
  it("restarts checkpoint counting in each stage", () => {
    const cp = Object.fromEntries(computeProgress(path, new Set()).modules.map((m) => [m.id, m.isCheckpoint]));
    expect(cp).toMatchObject({ h2: false, k3: true, n5a: false });
  });
  it("falls back to UTC for an invalid time zone", () => {
    expect(localDate(new Date("2026-12-12T23:30:00Z"), "Not/AZone")).toBe("2026-12-12");
  });
  it("keeps the streak across a DST change", () => {
    let s: StreakState = { streak: 3, longest_streak: 3, last_active_date: "2027-03-13" };
    s = applyActivity(s, new Date("2027-03-14T18:00:00Z"), "America/Los_Angeles"); // DST starts Mar 14
    expect(s.streak).toBe(4);
  });
});
