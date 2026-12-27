import { describe, expect, it, vi } from "vitest";
import { applyMoments, WATCH_XP, xpForTheEnd, type StoredWord } from "../progress";
import { HttpError } from "../../db";
import { cached, cacheKey, DAILY_STRETCHES, isMissingTable, Recent, returnStretch, spendStretch } from "../store";

// No service key here, so everything below runs on the stand-ins in memory.

describe("cached", () => {
  it("makes each thing once, even when two learners ask together", async () => {
    const make = vi.fn(async () => ["line"]);
    const [a, b] = await Promise.all([cached("t:once", make), cached("t:once", make)]);
    expect(await cached("t:once", make)).toBe(a);
    expect(b).toBe(a);
    expect(make).toHaveBeenCalledTimes(1);
  });

  it("does not remember a failure", async () => {
    const make = vi.fn().mockRejectedValueOnce(new Error("busy")).mockResolvedValueOnce(["line"]);
    await expect(cached("t:retry", make)).rejects.toThrow("busy");
    expect(await cached("t:retry", make)).toEqual(["line"]);
  });

  it("lets the next learner try when the first one is over the limit", async () => {
    const overLimit = vi.fn(async (): Promise<string[]> => {
      throw new HttpError(429, "daily_limit");
    });
    const make = vi.fn(async () => ["line"]);
    const first = cached("t:limit", overLimit);
    const others = [cached("t:limit", make), cached("t:limit", make)];
    await expect(first).rejects.toMatchObject({ status: 429 });
    expect(await Promise.all(others)).toEqual([["line"], ["line"]]);
    // The third one shared what the second one got.
    expect([overLimit.mock.calls.length, make.mock.calls.length]).toEqual([1, 1]);
  });

  it("tells everyone who waits when the service fails, without asking it once each", async () => {
    const make = vi.fn(async () => {
      throw new Error("busy");
    });
    const all = await Promise.allSettled([cached("t:down", make), cached("t:down", make), cached("t:down", make)]);
    expect(all.map((r) => r.status)).toEqual(["rejected", "rejected", "rejected"]);
    expect(make).toHaveBeenCalledTimes(1);
  });

  it("remembers that a stretch was silent", async () => {
    const make = vi.fn(async () => []);
    await cached("t:silent", make);
    await cached("t:silent", make);
    expect(make).toHaveBeenCalledTimes(1);
  });

  it("gives different keys to different things", () => {
    expect(cacheKey("gloss", 1, "a", "b")).not.toBe(cacheKey("gloss", 2, "a", "b"));
    expect(cacheKey("gloss", 1, "a", "b")).not.toBe(cacheKey("gloss", 1, "a", "c"));
    expect(cacheKey("gloss", 1, "a", "b")).not.toBe(cacheKey("gloss", 1, "a\nb"));
    expect(cacheKey("gloss", 1, "a")).toMatch(/^gloss:1:[0-9a-f]{40}$/);
  });
});

describe("the daily limit", () => {
  it("stops one learner at the limit, not the others, and starts again the next day", async () => {
    const day = new Date("2026-12-27T10:00:00Z");
    for (let i = 0; i < DAILY_STRETCHES; i++) await spendStretch("a", "heard", day);
    await expect(spendStretch("a", "heard", day)).rejects.toMatchObject({ status: 429 });
    await expect(spendStretch("b", "heard", day)).resolves.toBeUndefined();
    await expect(spendStretch("a", "heard", new Date("2026-12-28T00:00:00Z"))).resolves.toBeUndefined();
    // Subtitles used up doesn't mean meanings are.
    await expect(spendStretch("a", "explained", day)).resolves.toBeUndefined();
  });

  it("can be given back, once for each time it was spent", async () => {
    const day = new Date("2026-12-29T10:00:00Z");
    for (let i = 0; i < DAILY_STRETCHES; i++) await spendStretch("a", "heard", day);
    await returnStretch("a", "heard", day);
    await expect(spendStretch("a", "heard", day)).resolves.toBeUndefined();
    await expect(spendStretch("a", "heard", day)).rejects.toMatchObject({ status: 429 });

    await returnStretch("c", "heard", day);
    for (let i = 0; i < DAILY_STRETCHES; i++) await spendStretch("c", "heard", day);
    await expect(spendStretch("c", "heard", day)).rejects.toMatchObject({ status: 429 });
  });
});

describe("Recent", () => {
  it("drops what was used longest ago", () => {
    const r = new Recent<number>(2);
    r.set("a", 1);
    r.set("b", 2);
    r.get("a");
    r.set("c", 3);
    expect([r.get("a"), r.get("b"), r.get("c")]).toEqual([1, undefined, 3]);
  });
});

describe("missing tables", () => {
  it("are told apart from real errors", () => {
    expect(isMissingTable({ code: "PGRST205" })).toBe(true);
    expect(isMissingTable({ code: "42P01" })).toBe(true);
    expect(isMissingTable({ code: "23505" })).toBe(false);
    expect(isMissingTable(null)).toBe(false);
  });
});

describe("word progress", () => {
  const none = new Map<string, StoredWord>();

  it("gives XP for speaking, not for watching", () => {
    expect(applyMoments(none, [{ base: "公園", event: "english" }, { base: "公園", event: "spot" }]).xp).toBe(0);
    expect(applyMoments(none, [{ base: "公園", event: "said" }]).xp).toBe(WATCH_XP.said);
    expect(applyMoments(none, [{ base: "公園", event: "said" }, { base: "公園", event: "said" }]).xp).toBe(WATCH_XP.said + WATCH_XP.yours);
  });

  it("gives nothing for watching a YouTube video to its end, which YouTube forbids", () => {
    expect(xpForTheEnd("park")).toBe(WATCH_XP.scene);
    expect(xpForTheEnd("dQw4w9WgXcQ")).toBe(0);
  });

  it("takes the learner's word for a word they know, and pays once they say it", () => {
    const { words, xp } = applyMoments(none, [{ base: "公園", event: "known" }]);
    expect(words[0]).toMatchObject({ rung: 4, best: 0 });
    expect(xp).toBe(0);
    const known = new Map([["公園", words[0]]]);
    // Hearing it, skipping it or picking it from a list isn't saying it.
    expect(applyMoments(known, [{ base: "公園", event: "spot" }, { base: "公園", event: "skipped" }, { base: "公園", event: "helped" }]).xp).toBe(0);
    const once = applyMoments(known, [{ base: "公園", event: "said" }]);
    expect(once.xp).toBe(WATCH_XP.said);
    expect(applyMoments(new Map([["公園", once.words[0]]]), [{ base: "公園", event: "said" }]).xp).toBe(WATCH_XP.yours);
  });

  it("never pays twice for the same word", () => {
    const first = applyMoments(none, [{ base: "公園", event: "said" }, { base: "公園", event: "said" }]);
    const known = new Map(first.words.map((w) => [w.base, w]));
    const again = applyMoments(known, [{ base: "公園", event: "missed" }, { base: "公園", event: "said" }, { base: "公園", event: "said" }]);
    expect(again.words[0]).toMatchObject({ rung: 4, best: 4, missed: 1 });
    expect(again.xp).toBe(0);
  });

  it("keeps the reading, meaning and moment it was last met", () => {
    const { words } = applyMoments(none, [
      { base: "公園", event: "english", reading: "こうえん", meaning: "the park", atMs: 5000 },
      { base: "公園", event: "spot", atMs: 9000 },
      { base: "犬", event: "english" },
    ]);
    expect(words).toHaveLength(2);
    expect(words[0]).toMatchObject({ base: "公園", reading: "こうえん", meaning: "the park", at_ms: 9000, seen: 2 });
  });
});
