import { beforeEach, describe, expect, it, vi } from "vitest";
import { WatchError, type SaveBody, type ShelfVideo } from "../client";
import * as memory from "../memory";
import { REEL_MS } from "../reels";
import { Show, type ShowOptions } from "../show";
import type { Fix, Knows, RawLine, WatchLine, WordState } from "../types";
import { FakeScreen, fakeStorage } from "./fakes";

const ID = "aaaaaaaaaaa";
const raw = (start: number): RawLine => ({ start, end: start + 3000, text: "公園です" });
const line = ({ start, end }: { start: number; end: number }, meaning = "park"): WatchLine => ({ start, end, words: [{ text: "公園", base: "公園", meaning, reading: "こうえん" }, { text: "です" }] });
const aMoment = () => new Promise((r) => setTimeout(r));
const settle = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};
const shelfVideo = (patch: Partial<ShelfVideo> = {}): ShelfVideo => ({ id: ID, title: "", channel: "", positionMs: 0, durationMs: null, finished: false, hasScript: false, updatedAt: "2030-01-01T00:00:00Z", ...patch });

function setup(options: ShowOptions = {}, server: { script?: RawLine[]; fixes?: Fix[]; words?: WordState[]; canListen?: boolean; video?: Partial<ShelfVideo> & { nudgeMs?: number }; knows?: Knows } = {}) {
  const screen = new FakeScreen();
  const saved: SaveBody[] = [];
  const api = {
    openVideo: vi.fn(async () => ({
      video: server.video || server.script || server.fixes ? { ...shelfVideo(server.video), nudgeMs: server.video?.nudgeMs ?? 0, script: server.script ?? null, fixes: server.fixes ?? [] } : null,
      words: server.words ?? [],
      canListen: server.canListen ?? false,
      knows: server.knows ?? 0,
    })),
    saveVideo: vi.fn(async (_id: string, body: SaveBody) => {
      saved.push(body);
      return { saved: true, xp: 3 };
    }),
    lookUp: vi.fn(async () => ({ id: ID, startMs: 0, title: "Walk", channel: "Hana" })),
    annotateQuick: vi.fn(async (lines: RawLine[]) => lines.map((l) => line(l))),
    annotateFull: vi.fn(async (lines: RawLine[]) => lines.map((l) => line(l, "the park"))),
    listen: vi.fn(async (_id: string, reel: number) => [line(raw(reel * REEL_MS + 1000))]),
  };
  const show = new Show(ID, screen, { ...options, api });
  const play = (ms: number) => {
    for (let passed = 0; passed < ms; passed += 50) {
      if (screen.playing) screen.t += 50;
      show.tick();
    }
  };
  return { show, screen, api, saved, play };
}

beforeEach(() => {
  vi.stubGlobal("localStorage", fakeStorage());
  memory.setPrefs({ adult: true });
});

describe("finding the script", () => {
  it("listens to the video when the server can", async () => {
    const { show, api } = setup({}, { canListen: true });
    expect(show.getState().script).toBe("looking");
    await show.open();
    await settle();
    expect(api.listen).toHaveBeenCalledWith(ID, 0);
    expect(show.getState()).toMatchObject({ script: "ready", heard: true, trouble: null });
    expect(show.theater.getState().lines[0].words[0].meaning).toBe("the park");
  });

  it("asks once whether the learner is an adult before Google listens for them", async () => {
    memory.setPrefs({ adult: false });
    const { show, api } = setup({}, { canListen: true });
    await show.open();
    expect(show.getState()).toMatchObject({ script: "adults", trouble: null });
    expect(api.listen).not.toHaveBeenCalled();
    show.confirmAdult();
    await settle();
    expect(show.getState()).toMatchObject({ script: "ready", heard: true });

    const next = setup({}, { canListen: true });
    await next.show.open();
    await settle();
    expect(next.show.getState().script).toBe("ready");
  });

  it("asks for a transcript when nobody can listen, then takes a pasted one and keeps it", async () => {
    const { show, saved } = setup();
    await show.open();
    expect(show.getState()).toMatchObject({ script: "missing", trouble: null });
    await show.useScript([raw(1000), raw(5000)]);
    await settle();
    expect(show.getState()).toMatchObject({ script: "ready", heard: false });
    expect(show.theater.getState().lines).toHaveLength(2);
    expect(saved[0].script).toEqual([raw(1000), raw(5000)]);
    expect(memory.getScript(ID)).toHaveLength(2);
    expect(memory.getLocalShelf()[0]).toMatchObject({ id: ID, hasScript: true });
  });

  it("uses a transcript that was pasted on another device", async () => {
    const { show, saved, api } = setup({}, { script: [raw(1000)], canListen: true });
    await show.open();
    await settle();
    expect(show.getState().script).toBe("ready");
    expect(api.listen).not.toHaveBeenCalled();
    expect(saved).toEqual([]);
  });

  it("takes the transcript another device corrected, but not over one that couldn't be sent yet", async () => {
    const corrected = [{ ...raw(1000), text: "犬です" }];
    memory.putScript(ID, [raw(1000)]);
    const { show, api } = setup({}, { script: corrected });
    await show.open();
    await settle();
    expect(api.annotateQuick).toHaveBeenLastCalledWith(corrected);
    expect(memory.getScript(ID)).toEqual(corrected);

    const mine = [{ ...raw(1000), text: "猫です" }];
    memory.putScript(ID, mine);
    memory.putUnsent(ID, { patch: { script: mine }, batches: [] });
    const later = setup({}, { script: corrected });
    await later.show.open();
    await settle();
    expect(later.api.annotateQuick).toHaveBeenCalledTimes(1);
    expect(memory.getScript(ID)).toEqual(mine);
    expect(later.saved[0].script).toEqual(mine);
  });

  it("uses the newest transcript even when an older one is ready later", async () => {
    memory.putScript(ID, [raw(1000)]);
    const { show, api } = setup({}, { script: [raw(5000)] });
    let late!: () => void;
    api.annotateQuick.mockImplementationOnce((lines) => new Promise((r) => (late = () => r(lines.map((l) => line(l))))));
    await show.open();
    await settle();
    late();
    await settle();
    expect(show.theater.getState().lines.map((l) => l.start)).toEqual([5000]);
  });

  it("gives the server a transcript it doesn't have", async () => {
    memory.putScript(ID, [raw(1000)]);
    const { show, saved } = setup({}, { video: { title: "Walk" } });
    await show.open();
    await settle();
    expect(saved).toEqual([{ script: [raw(1000)] }]);
  });

  it("starts from this device's copy even when the server can't be reached", async () => {
    memory.putScript(ID, [raw(1000)]);
    const { show, api } = setup();
    api.openVideo.mockRejectedValue(new WatchError("offline"));
    await show.open();
    await settle();
    expect(show.getState()).toMatchObject({ script: "ready", trouble: null });
  });

  it("says why when the video can't be listened to", async () => {
    const { show, api } = setup({}, { canListen: true });
    api.listen.mockRejectedValue(new WatchError("listen_unavailable", 422));
    await show.open();
    await settle();
    expect(show.getState()).toMatchObject({ script: "missing", trouble: "listen_unavailable" });
  });

  it("asks again when the server couldn't be reached", async () => {
    const { show, api } = setup({}, { canListen: true });
    api.openVideo.mockRejectedValueOnce(new WatchError("offline"));
    await show.open();
    expect(show.getState()).toMatchObject({ script: "missing", trouble: "offline" });
    show.retry();
    expect(show.getState()).toMatchObject({ script: "looking", trouble: null });
    await settle();
    expect(show.getState()).toMatchObject({ script: "ready", heard: true, trouble: null });
  });

  it("holds on to a pasted transcript that couldn't be prepared, so nobody copies it twice", async () => {
    const { show, api, saved } = setup();
    await show.open();
    api.annotateQuick.mockRejectedValueOnce(new WatchError("offline"));
    await show.useScript([raw(1000), raw(5000)]);
    expect(show.getState()).toMatchObject({ script: "missing", trouble: "offline" });
    expect(saved).toEqual([]);
    show.retry();
    await settle();
    expect(show.getState()).toMatchObject({ script: "ready", trouble: null });
    expect(saved[0].script).toEqual([raw(1000), raw(5000)]);
  });

  it("has a scene's script at once", async () => {
    const { show, api } = setup({ lines: [line(raw(1000))], title: "At the park" });
    await show.open();
    expect(show.getState().script).toBe("ready");
    expect(api.annotateQuick).not.toHaveBeenCalled();
    expect(memory.getLocalShelf()[0].title).toBe("At the park");
  });
});

describe("its title", () => {
  it("is looked up when a video was opened by its address, and kept", async () => {
    const { show, api, saved } = setup();
    await show.open();
    await settle();
    expect(api.lookUp).toHaveBeenCalledWith(`https://www.youtube.com/watch?v=${ID}`);
    expect(show.getState()).toMatchObject({ title: "Walk", channel: "Hana" });
    expect(memory.getLocalShelf()[0]).toMatchObject({ title: "Walk", channel: "Hana" });
    show.away();
    await settle();
    expect(saved[0]).toMatchObject({ title: "Walk", channel: "Hana" });
  });

  it("isn't looked up twice, and a failed look-up changes nothing", async () => {
    memory.putOnShelf(ID, { title: "From the link", channel: "Hana" });
    const known = setup();
    await known.show.open();
    expect(known.api.lookUp).not.toHaveBeenCalled();
    const elsewhere = setup({}, { video: { title: "From another phone" } });
    await elsewhere.show.open();
    expect(elsewhere.api.lookUp).not.toHaveBeenCalled();

    vi.stubGlobal("localStorage", fakeStorage());
    const lost = setup();
    lost.api.lookUp.mockRejectedValue(new WatchError("offline"));
    await lost.show.open();
    await settle();
    expect(lost.show.getState().title).toBe("");
  });
});

describe("coming back", () => {
  it("starts a moment before the place this device remembers", () => {
    memory.putOnShelf(ID, { positionMs: 60_000, durationMs: 600_000 });
    expect(setup().screen.t).toBe(57_000);
  });

  it("goes to the place the server knows, whatever this device's clock says", async () => {
    // Another device went on since. Opening the ticket here has just touched this device's copy.
    memory.putOnShelf(ID, { positionMs: 60_000 });
    const { show, screen } = setup({}, { video: { positionMs: 90_000, nudgeMs: 500, updatedAt: "2020-01-01T00:00:00Z" } });
    await show.open();
    expect(screen.t).toBe(87_000);
    expect(show.theater.getState().nudge).toBe(500);
  });

  it("stays at this device's place when the server hasn't heard of it, and tells it", async () => {
    memory.putOnShelf(ID, { positionMs: 60_000 });
    memory.putUnsent(ID, { patch: { positionMs: 60_000, nudgeMs: -250 }, batches: [{ id: "1", moments: [{ base: "公園", event: "said" }] }] });
    const { show, screen, saved } = setup({}, { video: { title: "Walk", positionMs: 90_000, nudgeMs: 500 } });
    await show.open();
    await settle();
    expect(screen.t).toBe(57_000);
    expect(show.theater.getState().nudge).toBe(-250);
    expect(saved).toMatchObject([{ positionMs: 60_000, batches: [{ id: "1" }] }]);
    expect(memory.unsentIds()).toEqual([]);
  });

  it("starts over when it was nearly over, and follows a link that points into the video", () => {
    memory.putOnShelf(ID, { positionMs: 595_000, durationMs: 600_000 });
    expect(setup().screen.t).toBe(0);
    expect(setup({ startMs: 42_000 }).screen.t).toBe(42_000);
  });

  it("knows the words from last time", async () => {
    const { show } = setup({ lines: [line(raw(1000))] }, { words: [{ base: "公園", rung: 4, seen: 8, said: 5, missed: 0 }] });
    await show.open();
    expect(show.theater.getState().ladder.get("公園")?.rung).toBe(4);
  });
});

describe("correcting a line", () => {
  /** Splits "犬 です" at the space, so tests decide what the words are. */
  const words = (l: RawLine): WatchLine => ({ start: l.start, end: l.end, words: l.text.split(" ").map((text) => ({ text, base: text, meaning: `${text}?` })) });
  const textAt = (show: Show, i: number) => show.theater.getState().lines[i]?.words.map((w) => w.text).join(" ");

  it("changes what we heard, on this device and for the learner's others", async () => {
    const { show, api, saved } = setup({}, { canListen: true });
    api.annotateQuick.mockImplementation(async (lines) => lines.map(words));
    await show.open();
    await settle();
    await show.fixLine(0, " 犬 が います ");
    expect(textAt(show, 0)).toBe("犬 が います");
    expect(memory.getFixes(ID)).toEqual([{ start: 1000, text: "犬 が います" }]);
    show.away();
    await settle();
    expect(saved[0].fixes).toEqual([{ start: 1000, text: "犬 が います" }]);

    // Next time the same line is heard wrong again, a little earlier. The server never got this correction.
    memory.putUnsent(ID, { patch: { fixes: memory.getFixes(ID) }, batches: [] });
    const again = setup({}, { canListen: true, fixes: [{ start: 1200, text: "from another phone" }, { start: 46_000, text: "" }] });
    again.api.annotateQuick.mockImplementation(async (lines) => lines.map(words));
    await again.show.open();
    await settle();
    expect(textAt(again.show, 0)).toBe("犬 が います");
    // Taken out: it keeps its place, without words.
    again.screen.t = 46_500;
    again.show.tick();
    await settle();
    expect(again.show.theater.getState().lines.find((l) => l.start === 46_000)?.words).toEqual([]);
  });

  it("takes over what another device corrected later", async () => {
    memory.putFixes(ID, [{ start: 1000, text: "猫 です" }]);
    const { show, api } = setup({}, { canListen: true, fixes: [{ start: 1000, text: "犬 です" }] });
    api.annotateQuick.mockImplementation(async (lines) => lines.map(words));
    await show.open();
    await settle();
    expect(textAt(show, 0)).toBe("犬 です");
  });

  it("changes a pasted transcript itself", async () => {
    const { show, api } = setup();
    api.annotateQuick.mockImplementation(async (lines) => lines.map(words));
    await show.open();
    await show.useScript([raw(1000), raw(5000)]);
    await show.fixLine(0, "猫 です");
    await show.fixLine(1, "");
    expect(textAt(show, 0)).toBe("猫 です");
    expect(memory.getScript(ID)).toEqual([{ ...raw(1000), text: "猫 です" }]);
    expect(memory.getFixes(ID)).toEqual([]);
  });

  it("still shows the new words when the server can't split them", async () => {
    const { show, api } = setup({}, { canListen: true });
    await show.open();
    await settle();
    api.annotateQuick.mockRejectedValue(new WatchError("offline"));
    await show.fixLine(0, "犬がいます");
    expect(textAt(show, 0)).toBe("犬がいます");
  });

  it("drops the blank it was asking about and plays the line again", async () => {
    const { show, api, play } = setup({}, { canListen: true, words: [{ base: "公園", rung: 2, seen: 2, said: 0, missed: 0 }] });
    api.annotateQuick.mockImplementation(async (lines) => lines.map(words));
    api.listen.mockImplementation(async (_id, reel) => (reel ? [] : [line(raw(1000)), line(raw(5000))]));
    show.setPrefs({ pace: "speak" });
    await show.open();
    await settle();
    show.theater.play();
    play(9000);
    expect(show.theater.getState().stage).toBe("asking");
    await show.fixLine(1, "犬 が います");
    await aMoment();
    expect(show.theater.getState()).toMatchObject({ stage: "rolling", line: 1, ask: null });
    expect(show.theater.getState().plans[1].treatments).toEqual(["plain", "plain", "plain"]);
  });
});

describe("the learner's level", () => {
  const easy = { ...line(raw(1000)), words: [{ text: "公園", base: "公園", meaning: "park", reading: "こうえん", common: 2 as const }] };
  const taped = (show: Show) => show.theater.getState().plans[0].treatments[0];

  it("comes from Lingua until they choose, and then stays as they chose", async () => {
    const first = setup({ lines: [easy] }, { knows: 2 });
    await first.show.open();
    expect(first.show.getState().knows).toBe(2);
    expect(taped(first.show)).toBe("plain");

    first.show.setPrefs({ knows: 1 });
    expect(taped(first.show)).toBe("english");
    const later = setup({ lines: [easy] }, { knows: 2 });
    await later.show.open();
    expect(later.show.getState().knows).toBe(1);
    expect(taped(later.show)).toBe("english");
  });

  it("can be told that one word is known already", async () => {
    const { show, saved } = setup({ lines: [easy] });
    await show.open();
    expect(taped(show)).toBe("english");
    show.theater.know(0, 0);
    expect(taped(show)).toBe("plain");
    show.away();
    await settle();
    expect(saved[0].batches![0].moments).toEqual([{ base: "公園", event: "known", atMs: 1000, reading: "こうえん", meaning: "park" }]);
    expect(memory.getLocalWords()).toMatchObject([{ base: "公園", rung: 4 }]);
  });
});

describe("looking away", () => {
  /** Two reels that take their time. */
  async function atTheEdge() {
    const h = setup({}, { canListen: true });
    const reels: (() => void)[] = [];
    h.api.listen.mockImplementation((_id, reel) => new Promise((r) => reels.push(() => r([line(raw(reel * REEL_MS + 1000))]))));
    h.show.setPrefs({ pace: "watch" });
    void h.show.open();
    await settle();
    reels.shift()!();
    await settle();
    h.show.theater.play();
    h.play(REEL_MS + 1000);
    expect(h.show.theater.getState().stage).toBe("waiting");
    return { ...h, arrive: async () => (reels.shift()!(), await settle()) };
  }

  it("never lets the film roll in a hidden tab or behind a panel, and goes on when the learner is back", async () => {
    const { show, screen, arrive } = await atTheEdge();
    show.setReading(true);
    show.away();
    await arrive();
    expect(screen.playing).toBe(false);
    show.back();
    expect(show.theater.getState().stage).toBe("waiting");
    show.setReading(false);
    expect(show.theater.getState().stage).toBe("rolling");
  });

  it("closes the microphone, and opens it again when the learner is back", async () => {
    vi.useFakeTimers();
    try {
      const open = vi.fn();
      const letGo = vi.fn();
      const listen = () => (open(), { result: new Promise<never>(() => {}), released: Promise.resolve(), stop() {}, abort() {}, letGo });
      const { show, play } = setup({ lines: [line(raw(1000)), line(raw(5000))], ear: { supported: true, listen } }, { words: [{ base: "公園", rung: 2, seen: 2, said: 0, missed: 0 }] });
      show.setPrefs({ pace: "speak" });
      await show.open();
      show.theater.play();
      play(9000);
      await vi.advanceTimersByTimeAsync(300);
      expect(open).toHaveBeenCalledTimes(1);
      show.away();
      expect(letGo).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(5000);
      expect(open).toHaveBeenCalledTimes(1);
      show.back();
      await vi.advanceTimersByTimeAsync(300);
      expect(open).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("saving", () => {
  it("reports what happened to each word, and the place", async () => {
    const { show, screen, saved, play } = setup({ lines: [line(raw(1000)), line(raw(5000))] });
    screen.learn({ durationMs: 120_000 });
    await show.open();
    await settle();
    show.theater.play();
    play(5000);
    show.away();
    await settle();
    expect(screen.playing).toBe(false);
    expect(saved[0]).toMatchObject({ title: "Walk", channel: "Hana", durationMs: 120_000, positionMs: 5000, batches: [{ moments: [{ base: "公園", event: "english", reading: "こうえん", meaning: "park", atMs: 1000 }] }] });
    expect(memory.getLocalShelf()[0]).toMatchObject({ title: "Walk", positionMs: 5000 });
    expect(memory.getLocalWords()[0]).toMatchObject({ base: "公園", rung: 1 });
    expect(show.getState().xp).toBe(3);
  });

  it("counts the video as watched at the end, and not when leaving in the middle", async () => {
    const a = setup({ lines: [line(raw(1000)), line(raw(5000))] });
    a.screen.learn({ durationMs: 60_000 });
    await a.show.open();
    a.show.theater.play();
    a.play(3000);
    a.show.theater.finish();
    await settle();
    expect(a.saved.some((s) => s.finished)).toBe(false);

    const b = setup({ lines: [line(raw(1000)), line(raw(5000))] });
    await b.show.open();
    b.show.theater.setPace("watch");
    b.show.theater.play();
    b.play(12_000);
    b.screen.end();
    await settle();
    expect(b.saved.at(-1)).toMatchObject({ finished: true, positionMs: 0 });
    expect(memory.getLocalShelf()[0]).toMatchObject({ finished: true, positionMs: 0 });
  });

  it("doesn't take the end of what was heard so far for the end of the video", async () => {
    const { show, screen, saved, play } = setup({}, { canListen: true });
    screen.learn({ durationMs: 600_000 });
    await show.open();
    await settle();
    show.setPrefs({ pace: "watch" });
    show.theater.play();
    play(5000);
    expect(show.theater.getState().done.size).toBe(1);
    show.theater.finish();
    await settle();
    expect(saved.at(-1)).toMatchObject({ positionMs: 5000 });
    expect(saved.at(-1)).not.toHaveProperty("finished");
  });

  it("saves and lets go of everything when closed", async () => {
    const { show, screen, saved } = setup({ lines: [line(raw(1000))] });
    await show.open();
    show.theater.play();
    show.close();
    await settle();
    expect(screen.disposed).toBe(true);
    expect(saved).toHaveLength(1);
  });
});
