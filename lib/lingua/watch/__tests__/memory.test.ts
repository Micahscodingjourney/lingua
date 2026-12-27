import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ShelfVideo } from "../client";
import * as memory from "../memory";
import type { WordState } from "../types";
import { fakeStorage } from "./fakes";

let store: ReturnType<typeof fakeStorage>;
beforeEach(() => {
  store = fakeStorage();
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("document", undefined);
});

const video = (id: string, patch: Partial<ShelfVideo> = {}): ShelfVideo => ({ id, title: id, channel: "", positionMs: 0, durationMs: null, finished: false, hasScript: false, updatedAt: "2026-12-27T10:00:00Z", ...patch });
const word = (base: string, patch: Partial<WordState> = {}): WordState => ({ base, rung: 1, seen: 1, said: 0, missed: 0, ...patch });

describe("the shelf", () => {
  it("puts the latest video first and keeps a title once it knows one", () => {
    memory.putOnShelf("a", { title: "Walk" });
    memory.putOnShelf("b", { title: "Cook" });
    memory.putOnShelf("a", { title: "", positionMs: 9000 });
    expect(memory.getLocalShelf().map((v) => [v.id, v.title, v.positionMs])).toEqual([
      ["a", "Walk", 9000],
      ["b", "Cook", 0],
    ]);
    memory.takeOffShelf("a");
    expect(memory.getLocalShelf().map((v) => v.id)).toEqual(["b"]);
  });

  it("joins this device and the server, latest film first", () => {
    const merged = memory.mergeShelves(
      [video("a", { positionMs: 1000, durationMs: 9000, finished: true }), video("b")],
      [video("a", { positionMs: 5000, title: "", hasScript: true, updatedAt: "2026-12-27T11:00:00Z" }), video("c", { updatedAt: "2026-12-26T10:00:00Z" })],
    );
    expect(merged.map((v) => v.id)).toEqual(["a", "b", "c"]);
    expect(merged[0]).toMatchObject({ title: "a", durationMs: 9000, hasScript: true, finished: true });
  });

  it("trusts the server with the place, unless this device couldn't send its own yet", () => {
    // This device's clock is an hour ahead. That must not matter.
    const theirs = [video("a", { positionMs: 9000 })];
    const mine = [video("a", { positionMs: 5000, updatedAt: "2026-12-27T11:00:00Z" })];
    expect(memory.mergeShelves(theirs, mine)[0].positionMs).toBe(9000);
    expect(memory.mergeShelves(theirs, mine, new Set(["a"]))[0].positionMs).toBe(5000);
  });
});

describe("two people on one phone", () => {
  it("keeps their films and words apart", () => {
    vi.stubGlobal("document", { cookie: "theme=x; lingua-learner=hana0001" });
    memory.putOnShelf("a", { title: "Walk" });
    memory.putWords(new Map([["公園", word("公園")]]));
    vi.stubGlobal("document", { cookie: "lingua-learner=ken00002" });
    expect(memory.getLocalShelf()).toEqual([]);
    expect(memory.getLocalWords()).toEqual([]);
    vi.stubGlobal("document", { cookie: "lingua-learner=hana0001" });
    expect(memory.getLocalShelf()).toHaveLength(1);
  });
});

describe("words", () => {
  it("adds to what was there", () => {
    memory.putWords(new Map([["公園", word("公園")]]));
    memory.putWords(new Map([["犬", word("犬")], ["公園", word("公園", { rung: 3 })]]));
    expect(memory.getLocalWords().map((w) => [w.base, w.rung])).toEqual([["犬", 1], ["公園", 3]]);
  });
});

describe("scripts", () => {
  const lines = [{ start: 0, end: 1000, text: "公園です" }];
  it("comes back after a reload", () => {
    memory.putScript("a", lines);
    expect(memory.getScript("a")).toEqual(lines);
    expect(memory.getScript("b")).toBeNull();
  });
  it("lets go of the oldest when there is no more room", () => {
    store = fakeStorage(400);
    vi.stubGlobal("localStorage", store);
    for (const id of ["a", "b", "c", "d", "e", "f"]) memory.putScript(id, [...lines, ...lines]);
    expect(memory.getScript("f")).not.toBeNull();
    expect(memory.getScript("a")).toBeNull();
  });
});

describe("what the server hasn't heard yet", () => {
  const batches = [{ id: "1", moments: [{ base: "公園", event: "said" as const }] }];

  it("waits for each film on its own, and points to the transcript instead of keeping it twice", () => {
    const script = [{ start: 0, end: 1000, text: "公園です" }];
    memory.putScript("a", script);
    memory.putUnsent("a", { patch: { positionMs: 5, script }, batches });
    memory.putUnsent("b", { patch: {}, batches });
    expect(store.getItem("lingua:watch-unsent:guest")).not.toContain("公園です");
    expect(memory.getUnsent("a")).toEqual({ patch: { positionMs: 5, script }, batches });
    memory.putUnsent("a", null);
    expect(memory.unsentIds()).toEqual(["b"]);
    expect(memory.getUnsent("a")).toBeNull();
  });

  it("goes with the film when it is taken off the shelf", () => {
    memory.putUnsent("a", { patch: {}, batches });
    memory.takeOffShelf("a");
    expect(memory.unsentIds()).toEqual([]);
  });
});

describe("preferences", () => {
  it("start with sensible values and survive bad data", () => {
    store.setItem("lingua:watch-prefs:guest", "{oops");
    expect(memory.getPrefs()).toEqual(memory.DEFAULT_PREFS);
    memory.setPrefs({ pace: "speak" });
    expect(memory.getPrefs().pace).toBe("speak");
  });
  it("coaches once", () => {
    expect(memory.coachOnce("tape")).toBe(true);
    expect(memory.coachOnce("tape")).toBe(false);
  });
  it("works without storage at all", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(memory.getPrefs().pace).toBe("join");
    expect(() => memory.putWords(new Map())).not.toThrow();
  });
});

it("keeps everything under the learner's own tag, so it can go when their account does", () => {
  vi.stubGlobal("document", { cookie: "theme=dark; lingua-learner=1a2b3c4d" });
  memory.setPrefs({ pace: "speak" });
  memory.putOnShelf("a", { title: "Walk" });
  memory.putScript("a", [{ start: 0, end: 1000, text: "公園です" }]);
  memory.putFixes("a", [{ start: 0, text: "公園だ" }]);
  memory.putUnsent("a", { patch: { positionMs: 5 }, batches: [] });
  memory.putWords(new Map([["公園", word("公園")]]));
  expect(store.keys().length).toBeGreaterThanOrEqual(6);
  // The shape components/auth/ForgetPhone.tsx clears.
  for (const key of store.keys()) expect(key).toMatch(/^lingua:[^:]+:1a2b3c4d$/);
});
