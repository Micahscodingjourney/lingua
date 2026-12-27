import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ListenOptions, ListenResult, Listening } from "@/lib/speech";
import { Ear, type EarOptions } from "../ear";
import { CHEER_MS, Theater } from "../theater";
import type { WatchLine } from "../types";
import { FakeScreen } from "./fakes";

const bridge = { text: "橋", base: "橋", meaning: "bridge", reading: "はし" };
const LINES: WatchLine[] = [
  { start: 0, end: 800, words: [{ text: "ねえ" }] },
  { start: 1500, end: 3000, words: [bridge, { text: "です" }] },
  { start: 20_000, end: 22_000, words: [{ text: "橋", base: "橋2", meaning: "bridge", reading: "はし" }] },
];

/** A microphone the test speaks into. */
class FakeMic {
  opened = 0;
  options!: ListenOptions;
  private settle!: (r: ListenResult) => void;
  private release!: () => void;
  stopped = false;
  live = false;
  listen = (options: ListenOptions): Listening => {
    this.opened++;
    this.options = options;
    this.live = true;
    const result = new Promise<ListenResult>((r) => (this.settle = r));
    const released = new Promise<void>((r) => (this.release = r));
    return {
      result,
      released,
      stop: () => void (this.stopped = true),
      abort: () => {
        this.live = false;
        this.settle({ ok: false, error: "aborted" });
      },
      letGo: () => {
        this.live = false;
        this.settle({ ok: false, error: "aborted" });
      },
    };
  };
  start = () => this.options.onStart?.();
  hears = (...alternatives: string[]) => {
    this.options.onInterim?.(alternatives);
    if (this.options.until?.(alternatives)) this.live = false;
  };
  ends = async (...alternatives: string[]) => {
    this.live = false;
    this.settle({ ok: true, alternatives });
    this.release();
    await vi.advanceTimersByTimeAsync(0);
  };
  fails = async (error: "no-speech" | "denied" | "network" | "unsupported") => {
    this.live = false;
    this.settle({ ok: false, error });
    this.release();
    await vi.advanceTimersByTimeAsync(0);
  };
  letGo = async () => {
    this.release();
    await vi.advanceTimersByTimeAsync(0);
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function atBlank(options: Partial<EarOptions> = {}) {
  const screen = new FakeScreen();
  const mic = new FakeMic();
  const toKana = vi.fn(async (texts: string[]) => texts.map(() => "はし"));
  const ref: { ear?: Ear } = {};
  const theater = new Theater(screen, { lines: LINES, pace: "speak", ladder: new Map([["橋", { base: "橋", rung: 2, seen: 2, said: 0, missed: 0 }]]), beforePlay: () => ref.ear!.free() });
  const ear = (ref.ear = new Ear(theater, { listen: mic.listen, toKana, supported: true, on: true, ...options }));
  const roll = (ms: number) => {
    for (let passed = 0; passed < ms; passed += 50) {
      if (screen.playing) screen.t += 50;
      theater.tick();
    }
  };
  theater.play();
  roll(3500);
  expect(theater.getState().stage).toBe("asking");
  await vi.advanceTimersByTimeAsync(300);
  return { screen, mic, theater, ear, toKana, roll, ask: () => theater.getState().ask };
}

describe("listening at a blank", () => {
  it("opens by itself and inks beats in while the learner talks", async () => {
    const { ear, mic } = await atBlank();
    expect(mic.opened).toBe(1);
    expect(mic.options.expect).toEqual(["橋", "はし", "橋です"]);
    expect(ear.getState().mic).toBe("starting");
    mic.start();
    expect(ear.getState().mic).toBe("listening");
    mic.hears("は");
    expect(ear.getState().hits).toEqual([true, false]);
  });

  it("takes the word the moment it is heard, and plays on once the microphone lets go", async () => {
    const { mic, ask, screen, theater } = await atBlank();
    mic.start();
    mic.hears("はし");
    expect(ask()?.status).toBe("right");
    expect(mic.live).toBe(false);
    await vi.advanceTimersByTimeAsync(CHEER_MS + 10);
    expect(theater.getState().stage).toBe("rolling");
    expect(screen.playing).toBe(false);
    await mic.letGo();
    expect(screen.playing).toBe(true);
  });

  it("looks up kanji it can't read before judging", async () => {
    const { mic, ask, toKana } = await atBlank();
    mic.start();
    await mic.ends("箸");
    expect(toKana).toHaveBeenCalledWith(["箸"]);
    expect(ask()?.status).toBe("right");
  });

  it("plays the line again after a miss, then listens again", async () => {
    const { mic, ask, ear, roll } = await atBlank();
    mic.start();
    await mic.ends("ねこ");
    expect(ask()).toMatchObject({ status: "miss", tries: 1 });
    expect(ear.getState().note).toEqual({ kind: "heard", text: "ねこ", close: false });
    await vi.advanceTimersByTimeAsync(1400);
    expect(ask()?.replaying).toBe(true);
    roll(3500);
    expect(ask()?.replaying).toBe(false);
    await vi.advanceTimersByTimeAsync(300);
    expect(mic.opened).toBe(2);
  });

  it("leaves the next step to the learner after two misses", async () => {
    const { mic, ask, roll } = await atBlank();
    mic.start();
    await mic.ends("ねこ");
    await vi.advanceTimersByTimeAsync(1400);
    roll(3500);
    await vi.advanceTimersByTimeAsync(300);
    await mic.ends("ねこ");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(ask()).toMatchObject({ tries: 2, replaying: false });
    expect(mic.opened).toBe(2);
  });

  it("tries once more after silence, then rests", async () => {
    const { mic, ear, ask } = await atBlank();
    await mic.fails("no-speech");
    expect(ear.getState().note).toEqual({ kind: "silence" });
    await vi.advanceTimersByTimeAsync(300);
    expect(mic.opened).toBe(2);
    await mic.fails("no-speech");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(mic.opened).toBe(2);
    expect(ask()?.tries).toBe(0);
    ear.tap();
    expect(mic.opened).toBe(3);
  });

  it("takes the word out of the whole line", async () => {
    const { mic, ask } = await atBlank();
    mic.start();
    mic.hears("橋です");
    expect(ask()?.status).toBe("right");
  });

  it("is quiet while the line plays again, and a tap cuts the replay short", async () => {
    const { mic, theater, ask, ear, screen } = await atBlank();
    mic.start();
    theater.again();
    expect(mic.live).toBe(false);
    expect(ear.getState().mic).toBe("off");
    ear.tap();
    expect(ask()?.replaying).toBe(false);
    expect(screen.playing).toBe(false);
    expect(mic.opened).toBe(2);
  });

  it("stays closed while the line plays again, whatever else wants it open", async () => {
    const { mic, theater, ear, roll } = await atBlank();
    theater.again();
    await mic.letGo();
    ear.setOn(true);
    ear.setAway(true);
    ear.setAway(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(mic.opened).toBe(1);
    roll(3500);
    await vi.advanceTimersByTimeAsync(300);
    expect(mic.opened).toBe(2);
  });

  it("finishes early when the learner taps while talking", async () => {
    const { mic, ear } = await atBlank();
    mic.start();
    ear.tap();
    expect(mic.stopped).toBe(true);
  });

  it("closes when the blank is skipped", async () => {
    const { mic, theater, ear } = await atBlank();
    mic.start();
    theater.skip();
    expect(mic.live).toBe(false);
    expect(ear.getState()).toMatchObject({ mic: "off" });
  });
});

describe("picking instead", () => {
  it("lets go of the microphone until the learner wants to speak again", async () => {
    const { mic, theater, ear, roll } = await atBlank();
    mic.start();
    expect(ear.picking).toBe(false);
    ear.choose("pick");
    expect(ear.picking).toBe(true);
    expect(mic.live).toBe(false);
    await mic.letGo();
    theater.again();
    roll(3500);
    await vi.advanceTimersByTimeAsync(2000);
    expect(mic.opened).toBe(1);
    ear.choose("say");
    expect(ear.picking).toBe(false);
    expect(mic.opened).toBe(2);
  });

  it("is only for this blank", async () => {
    const { mic, theater, ear, roll, ask } = await atBlank();
    ear.choose("pick");
    await mic.letGo();
    theater.skip();
    roll(20_000);
    await vi.advanceTimersByTimeAsync(300);
    expect(ask()?.line).toBe(2);
    expect(ear.picking).toBe(false);
    expect(mic.opened).toBe(2);
  });

  it("is offered after two misses, and then the microphone waits to be asked", async () => {
    const { mic, theater, ear, roll } = await atBlank();
    await mic.ends("ねこ");
    await vi.advanceTimersByTimeAsync(1400);
    roll(3500);
    await vi.advanceTimersByTimeAsync(300);
    await mic.ends("ねこ");
    expect(ear.picking).toBe(true);
    theater.again();
    roll(5000);
    await vi.advanceTimersByTimeAsync(2000);
    expect(mic.opened).toBe(2);
    ear.choose("say");
    expect(mic.opened).toBe(3);
    // Having asked for it, they get it back after a replay too.
    theater.again();
    await mic.letGo();
    roll(5000);
    await vi.advanceTimersByTimeAsync(300);
    expect(mic.opened).toBe(4);
  });
});

describe("when listening doesn't work", () => {
  it("waits for a tap in browsers that want one, and only then believes a refusal", async () => {
    const { mic, ear } = await atBlank();
    await mic.fails("denied");
    expect(ear.getState().cannot).toBeNull();
    ear.tap();
    await mic.fails("denied");
    // Said at the blank where it happened, not only in the settings.
    expect(ear.getState()).toMatchObject({ cannot: "denied", note: { kind: "cannot" } });
    expect(ear.speaking).toBe(false);
  });

  it("gives up on the speech service after two failures", async () => {
    const { mic, ear } = await atBlank();
    await mic.fails("network");
    expect(ear.getState().cannot).toBeNull();
    await vi.advanceTimersByTimeAsync(1400);
    await mic.fails("network");
    expect(ear.getState()).toMatchObject({ cannot: "network", note: { kind: "cannot" } });
  });

  it("stops listening while a panel is open, and opens again after", async () => {
    const { mic, ear } = await atBlank();
    ear.setAway(true);
    expect(mic.live).toBe(false);
    await vi.advanceTimersByTimeAsync(2000);
    expect(mic.opened).toBe(1);
    expect(ear.getState().note).toBeNull();
    ear.setAway(false);
    await vi.advanceTimersByTimeAsync(300);
    expect(mic.opened).toBe(2);
  });

  it("offers words to pick when it hears nothing at all, whichever blank it is", async () => {
    const { mic, ear, theater, roll, ask } = await atBlank();
    await mic.fails("no-speech");
    await vi.advanceTimersByTimeAsync(300);
    await mic.fails("no-speech");
    expect(ear.getState().cannot).toBeNull();
    theater.skip();
    await vi.advanceTimersByTimeAsync(10);
    roll(20_000);
    await vi.advanceTimersByTimeAsync(300);
    expect(ask()?.line).toBe(2);
    await mic.fails("no-speech");
    expect(ear.getState()).toMatchObject({ cannot: "silent", note: { kind: "cannot" } });
    expect(ear.speaking).toBe(false);
    // Silence is nobody's mistake.
    expect(ask()?.tries).toBe(0);

    ear.choose("say");
    expect(ear.speaking).toBe(true);
    expect(ear.picking).toBe(false);
    expect(mic.opened).toBe(4);
    await mic.fails("no-speech");
    expect(ear.picking).toBe(true);
  });

  it("starts counting again as soon as it hears something", async () => {
    const { mic, ear } = await atBlank();
    await mic.fails("no-speech");
    await vi.advanceTimersByTimeAsync(300);
    mic.hears("は");
    await mic.fails("no-speech");
    ear.tap();
    await mic.fails("no-speech");
    expect(ear.getState().cannot).toBeNull();
  });

  it("never opens when the learner would rather pick, until they switch it on", async () => {
    const { mic, ear } = await atBlank({ on: false });
    expect(mic.opened).toBe(0);
    ear.setOn(true);
    await vi.advanceTimersByTimeAsync(300);
    expect(mic.opened).toBe(1);
  });

  it("says so in a browser without speech recognition", async () => {
    const { mic, ear } = await atBlank({ supported: false });
    expect(mic.opened).toBe(0);
    expect(ear.getState().cannot).toBe("unsupported");
    ear.setOn(true);
    expect(ear.getState().cannot).toBe("unsupported");
  });
});
