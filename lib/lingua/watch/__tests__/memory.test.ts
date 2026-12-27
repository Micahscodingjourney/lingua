import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ShelfVideo } from "../client";
import * as memory from "../memory";
import type { WordState } from "../types";

/** Just enough of localStorage, with a size limit. */
function storage(limit = Infinity) {
  const items = new Map<string, string>();
  return {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => {
      const others = [...items].reduce((n, [key, value]) => n + (key === k ? 0 : value.length), 0);
      if (others + v.length > limit) throw new Error("QuotaExceededError");
      items.set(k, v);
    },
    removeItem: (k: string) => void items.delete(k),
    keys: () => [...items.keys()],
  };
}
let store: ReturnType<typeof storage>;
beforeEach(() => {
  store = storage();
  vi.stubGlobal("localStorage", store);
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

  it("joins this device and the server, newest place in the video wins", () => {
    const merged = memory.mergeShelves(
      [video("a", { positionMs: 1000, title: "Walk", finished: true }), video("b")],
      [video("a", { positionMs: 5000, title: "", hasScript: true, updatedAt: "2026-12-27T11:00:00Z" }), video("c", { updatedAt: "2026-12-26T10:00:00Z" })],
    );
    expect(merged.map((v) => v.id)).toEqual(["a", "b", "c"]);
    expect(merged[0]).toMatchObject({ positionMs: 5000, title: "Walk", hasScript: true, finished: true });
  });
});

describe("words", () => {
  it("trusts the copy that has seen more", () => {
    const merged = memory.mergeWords([word("公園", { rung: 2, seen: 4 })], [word("公園", { rung: 1, seen: 2 }), word("犬")]);
    expect(merged.get("公園")?.rung).toBe(2);
    expect(merged.size).toBe(2);
  });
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
    store = storage(400);
    vi.stubGlobal("localStorage", store);
    for (const id of ["a", "b", "c", "d", "e", "f"]) memory.putScript(id, [...lines, ...lines]);
    expect(memory.getScript("f")).not.toBeNull();
    expect(memory.getScript("a")).toBeNull();
  });
});

describe("preferences", () => {
  it("start with sensible values and survive bad data", () => {
    store.setItem("lingua.watch.prefs", "{oops");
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
