import { describe, expect, it, vi } from "vitest";
import { WatchError } from "../client";
import { REEL_MS, Reels, type ReelsOptions, type ReelsState } from "../reels";
import type { RawLine, WatchLine } from "../types";

const line = (start: number, text = "公園"): WatchLine => ({ start, end: start + 2000, words: [{ text, base: text, meaning: "park" }] });
const settle = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

function make(options: Partial<ReelsOptions>) {
  const states: ReelsState[] = [];
  const reels = new Reels({ onChange: (s) => states.push(s), wait: async () => {}, ...options });
  return { reels, states, last: () => reels.state };
}

describe("a video that Lingua listens to", () => {
  it("gets the first reel, then keeps two more ready", async () => {
    const listen = vi.fn(async (n: number) => [line(n * REEL_MS + 1000)]);
    const { reels, last } = make({ listen });
    reels.moveTo(0);
    await settle();
    expect(listen.mock.calls.map((c) => c[0])).toEqual([0, 1, 2]);
    expect(last().readyUntil).toBe(3 * REEL_MS);
    reels.moveTo(REEL_MS + 5);
    await settle();
    expect(listen.mock.calls.map((c) => c[0])).toEqual([0, 1, 2, 3]);
    expect(last().lines.map((l) => l.start)).toEqual([1000, 46_000, 91_000, 136_000]);
  });

  it("asks for one reel at a time, so the first one arrives sooner", async () => {
    let arrive!: (l: WatchLine[]) => void;
    const listen = vi.fn(() => new Promise<WatchLine[]>((r) => (arrive = r)));
    const { reels, last } = make({ listen });
    reels.moveTo(0);
    reels.moveTo(100);
    await settle();
    expect(listen).toHaveBeenCalledTimes(1);
    expect(last().readyUntil).toBe(100);
    arrive([]);
    await settle();
    expect(listen).toHaveBeenCalledTimes(2);
    // A reel where nobody speaks is ready too.
    expect(last().readyUntil).toBe(REEL_MS);
  });

  it("stops at the end of the video", async () => {
    const listen = vi.fn(async (_n: number) => [] as WatchLine[]);
    const { reels, last } = make({ listen });
    reels.setDuration(REEL_MS + 10_000);
    reels.moveTo(0);
    await settle();
    expect(listen).toHaveBeenCalledTimes(2);
    expect(last().readyUntil).toBe(Infinity);
  });

  it("follows the learner to another part of the video", async () => {
    const listen = vi.fn(async (n: number) => [line(n * REEL_MS + 1000)]);
    const { reels, last } = make({ listen });
    reels.moveTo(0);
    await settle();
    reels.moveTo(10 * REEL_MS + 5000);
    expect(last().readyUntil).toBe(10 * REEL_MS + 5000);
    await settle();
    expect(listen.mock.calls.map((c) => c[0])).toEqual([0, 1, 2, 10, 11, 12]);
    expect(last().readyUntil).toBe(13 * REEL_MS);
  });

  it("tries again when the service is busy", async () => {
    const listen = vi.fn().mockRejectedValueOnce(new WatchError("listen_busy", 503)).mockResolvedValue([]);
    const { reels, last } = make({ listen });
    reels.moveTo(0);
    await settle();
    expect(last().problem).toBeNull();
    expect(last().readyUntil).toBe(3 * REEL_MS);
  });

  it("says what is wrong when trying again won't help, and can be told to retry", async () => {
    const listen = vi.fn().mockRejectedValueOnce(new WatchError("listen_unavailable", 422)).mockResolvedValue([]);
    const { reels, last } = make({ listen });
    reels.moveTo(0);
    await settle();
    expect(last().problem).toBe("listen_unavailable");
    expect(listen).toHaveBeenCalledTimes(1);
    reels.retry();
    await settle();
    expect(last().problem).toBeNull();
    expect(last().readyUntil).toBe(3 * REEL_MS);
  });
});

describe("a pasted script", () => {
  const script = [line(1000), line(50_000), line(200_000)];

  it("is ready at once, all of it", () => {
    const { last } = make({ script });
    expect(last()).toEqual({ lines: script, readyUntil: Infinity, problem: null });
  });

  it("gets better meanings around the learner, a reel at a time", async () => {
    const explain = vi.fn(async (raw: RawLine[]) => raw.map((r) => ({ ...line(r.start), en: "At the park." })));
    const { reels, last } = make({ script, explain });
    reels.moveTo(0);
    await settle();
    expect(explain).toHaveBeenCalledTimes(2);
    expect(last().lines.map((l) => l.en)).toEqual(["At the park.", "At the park.", undefined]);
    reels.moveTo(190_000);
    await settle();
    expect(last().lines[2].en).toBe("At the park.");
  });

  it("keeps the quick meanings when the words don't line up", async () => {
    const explain = async (raw: RawLine[]) => raw.map((r) => ({ ...line(r.start), words: [{ text: "公" }, { text: "園" }] }));
    const { reels, last } = make({ script, explain });
    reels.moveTo(0);
    await settle();
    expect(last().lines).toEqual(script);
  });

  it.each([
    ["the day's limit is reached", new WatchError("daily_limit", 429)],
    ["there is no key", new WatchError("meanings_not_set_up", 501)],
  ])("stops asking for better meanings when %s", async (_, problem) => {
    const explain = vi.fn().mockRejectedValue(problem);
    const { reels } = make({ script, explain });
    reels.moveTo(0);
    await settle();
    const asked = explain.mock.calls.length;
    reels.moveTo(200_000);
    await settle();
    expect(explain).toHaveBeenCalledTimes(asked);
  });

  it("asks again when Claude is busy, a few times at most", async () => {
    const better = async (raw: RawLine[]) => raw.map((r) => ({ ...line(r.start), en: "At the park." }));
    const busy = new WatchError("meanings_busy", 503);
    const one = vi.fn(better).mockRejectedValueOnce(busy).mockRejectedValueOnce(new WatchError("offline"));
    const first = make({ script: [line(1000)], explain: one });
    first.reels.moveTo(0);
    await settle();
    expect(one).toHaveBeenCalledTimes(3);
    expect(first.last().lines[0].en).toBe("At the park.");

    const never = vi.fn().mockRejectedValue(busy);
    const second = make({ script: [line(1000)], explain: never });
    second.reels.moveTo(0);
    await settle();
    // The player says where it is many times a second.
    for (let ms = 100; ms < 3000; ms += 100) second.reels.moveTo(ms);
    await settle();
    expect(never).toHaveBeenCalledTimes(4);
  });

  it("leaves a stretch alone that Claude can't explain, and asks about the next one", async () => {
    const explain = vi.fn(async (raw: RawLine[]) => raw.map((r) => ({ ...line(r.start), en: "At the park." }))).mockRejectedValueOnce(new WatchError("meanings_failed", 502));
    const { reels, last } = make({ script, explain });
    reels.moveTo(0);
    await settle();
    reels.moveTo(2000);
    await settle();
    expect(explain).toHaveBeenCalledTimes(2);
    expect(last().lines.map((l) => l.en)).toEqual([undefined, "At the park.", undefined]);
  });

  it("stops asking when the learner has left", async () => {
    let goOn!: () => void;
    const explain = vi.fn().mockRejectedValue(new WatchError("meanings_busy", 503));
    const { reels } = make({ script: [line(1000)], explain, wait: () => new Promise((r) => (goOn = r)) });
    reels.moveTo(0);
    await settle();
    reels.close();
    goOn();
    await settle();
    expect(explain).toHaveBeenCalledTimes(1);
  });
});
