import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { listenJapanese as Listen } from "../listen";

/** Stands in for the browser's recogniser. Each test drives the events itself. */
class FakeRecognition {
  static made: FakeRecognition[] = [];
  static startError: Error | null = null;
  lang = "";
  interimResults = false;
  continuous = true;
  maxAlternatives = 1;
  phrases: unknown[] = [];
  onstart: (() => void) | null = null;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  stop = vi.fn();
  abort = vi.fn();
  constructor() {
    FakeRecognition.made.push(this);
  }
  start() {
    if (FakeRecognition.startError) throw FakeRecognition.startError;
    this.onstart?.();
  }
  /** Each argument is a segment: its ranked guesses. */
  hear(...segments: string[][]) {
    this.onresult?.({ results: segments.map((s) => s.map((transcript) => ({ transcript }))) });
  }
}

const g = globalThis as unknown as Record<string, unknown>;
let listenJapanese: typeof Listen;
const last = () => FakeRecognition.made[FakeRecognition.made.length - 1];

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules(); // forget refused hints and any open session
  FakeRecognition.made = [];
  FakeRecognition.startError = null;
  g.webkitSpeechRecognition = FakeRecognition;
  ({ listenJapanese } = await import("../listen"));
});
afterEach(() => {
  vi.useRealTimers();
  delete g.webkitSpeechRecognition;
  delete g.SpeechRecognitionPhrase;
});

describe("listenJapanese", () => {
  it("asks for Japanese with several guesses and returns them all", async () => {
    const onInterim = vi.fn();
    const l = listenJapanese({ onInterim });
    expect(last()).toMatchObject({ lang: "ja-JP", interimResults: true, maxAlternatives: 5 });
    last().hear(["雨", "飴"]);
    expect(onInterim).toHaveBeenLastCalledWith(["雨", "飴"]);
    last().onend!();
    await expect(l.result).resolves.toEqual({ ok: true, alternatives: ["雨", "飴"] });
    await expect(l.released).resolves.toBeUndefined();
  });

  it("joins segments, keeping the guesses of the last one", async () => {
    const l = listenJapanese();
    last().hear(["お水を"], ["ください", "下さい"]);
    last().onend!();
    await expect(l.result).resolves.toEqual({ ok: true, alternatives: ["お水をください", "お水を下さい"] });
  });

  it("ends the turn after a short silence, since Safari may never say it is final", async () => {
    listenJapanese({ quietMs: 1000 });
    last().hear(["すみ"]);
    vi.advanceTimersByTime(900);
    last().hear(["すみません"]);
    vi.advanceTimersByTime(900);
    expect(last().stop).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(last().stop).toHaveBeenCalledOnce();
  });

  it("ends the turn at once when it has heard enough", async () => {
    const l = listenJapanese({ until: (heard) => heard.includes("すみません") });
    last().hear(["すみ"]);
    expect(last().stop).not.toHaveBeenCalled();
    last().hear(["すみません"]);
    expect(last().stop).toHaveBeenCalledOnce();
    last().onend!();
    await expect(l.result).resolves.toEqual({ ok: true, alternatives: ["すみません"] });
  });

  it("answers with what it heard even if the end event never comes", async () => {
    const l = listenJapanese({ quietMs: 1000 });
    last().hear(["すみません"]);
    vi.advanceTimersByTime(1000 + 1500);
    await expect(l.result).resolves.toEqual({ ok: true, alternatives: ["すみません"] });
    await expect(l.released).resolves.toBeUndefined();
  });

  it("settles at once when cancelled, and reports the mic free when the browser says so", async () => {
    const l = listenJapanese();
    let free = false;
    void l.released.then(() => (free = true));
    l.abort();
    await expect(l.result).resolves.toEqual({ ok: false, error: "aborted" });
    expect(last().abort).toHaveBeenCalledOnce();
    expect(free).toBe(false);
    last().onend!();
    await l.released;
    expect(free).toBe(true);
  });

  it.each([
    ["not-allowed", "denied"],
    ["service-not-allowed", "denied"],
    ["no-speech", "no-speech"],
    ["network", "network"],
    ["audio-capture", "unsupported"],
  ])("reports %s as %s", async (error, expected) => {
    const l = listenJapanese();
    last().onerror!({ error });
    last().onend!();
    await expect(l.result).resolves.toEqual({ ok: false, error: expected });
  });

  it("reports silence as no-speech and a missing recogniser as unsupported", async () => {
    const quiet = listenJapanese();
    last().onend!();
    await expect(quiet.result).resolves.toEqual({ ok: false, error: "no-speech" });
    delete g.webkitSpeechRecognition;
    await expect(listenJapanese().result).resolves.toEqual({ ok: false, error: "unsupported" });
  });

  it("offers the expected phrase as a hint, and retries without it when refused", async () => {
    g.SpeechRecognitionPhrase = class {
      constructor(public phrase: string) {}
    };
    const l = listenJapanese({ expect: "雨" });
    expect(last().phrases).toEqual([{ phrase: "雨" }]);
    last().onerror!({ error: "phrases-not-supported" });
    last().onend!();
    expect(FakeRecognition.made).toHaveLength(2);
    expect(last().phrases).toEqual([]);
    last().hear(["雨"]);
    last().onend!();
    await expect(l.result).resolves.toEqual({ ok: true, alternatives: ["雨"] });
    // It doesn't offer hints again for the rest of the visit.
    listenJapanese({ expect: "雨" });
    expect(last().phrases).toEqual([]);
  });

  it("lets go at once when the answer no longer matters", async () => {
    const l = listenJapanese();
    l.letGo();
    expect(last().abort).toHaveBeenCalledOnce();
    await expect(l.result).resolves.toEqual({ ok: false, error: "aborted" });
  });

  it("only listens to one thing at a time", async () => {
    const first = listenJapanese();
    listenJapanese();
    await expect(first.result).resolves.toEqual({ ok: false, error: "aborted" });
  });
});

describe("on an iPhone", () => {
  const spoken: string[] = [];
  let finishCue: (() => void) | undefined;

  beforeEach(() => {
    spoken.length = 0;
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) Version/27.2 Safari/604.1", platform: "iPhone", maxTouchPoints: 5 });
    vi.stubGlobal("SpeechSynthesisUtterance", class {
      onend?: () => void;
      constructor(public text: string) {}
    });
    vi.stubGlobal("speechSynthesis", {
      speak: (u: { text: string; onend?: () => void }) => {
        spoken.push(u.text);
        finishCue = () => u.onend?.();
      },
      cancel: vi.fn(),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  /** Let the phone say its cue, so the turn opens. */
  const open = async () => {
    await vi.advanceTimersByTimeAsync(1);
    finishCue!();
    await vi.advanceTimersByTimeAsync(400);
  };

  it("has the phone say go ahead before it listens", async () => {
    listenJapanese();
    await vi.advanceTimersByTimeAsync(1);
    expect(spoken).toEqual(["はい、どうぞ"]);
    expect(FakeRecognition.made).toHaveLength(0);
    finishCue!();
    await vi.advanceTimersByTimeAsync(400);
    expect(FakeRecognition.made).toHaveLength(1);
  });

  it("answers after a silence without cutting the turn short", async () => {
    const l = listenJapanese({ quietMs: 1000 });
    await open();
    last().hear(["すみません"]);
    await vi.advanceTimersByTimeAsync(1000);
    await expect(l.result).resolves.toEqual({ ok: true, alternatives: ["すみません"] });
    expect(last().stop).not.toHaveBeenCalled();
    expect(last().abort).not.toHaveBeenCalled();
    let free = false;
    void l.released.then(() => (free = true));
    last().onend!();
    await vi.advanceTimersByTimeAsync(1);
    expect(free).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(last().abort).not.toHaveBeenCalled();
  });

  it("lets go of a turn that never ends, and calls a deaf one silence", async () => {
    const l = listenJapanese({ maxMs: 5000 });
    await open();
    await vi.advanceTimersByTimeAsync(8000);
    await expect(l.result).resolves.toEqual({ ok: false, error: "no-speech" });
    await vi.advanceTimersByTimeAsync(4000);
    expect(last().abort).toHaveBeenCalledOnce();
    await expect(l.released).resolves.toBeUndefined();
  });

  it("waits for the last turn to run out before opening the next", async () => {
    listenJapanese({ until: () => true });
    await open();
    const first = last();
    first.hear(["すみません"]);
    listenJapanese();
    await vi.advanceTimersByTimeAsync(500);
    expect(spoken).toHaveLength(1);
    first.onend!();
    await open();
    expect(spoken).toHaveLength(2);
    expect(FakeRecognition.made).toHaveLength(2);
    expect(first.abort).not.toHaveBeenCalled();
  });

  it("lets go without cutting the turn short, and without opening one that is still on its way", async () => {
    const open1 = listenJapanese();
    await open();
    open1.letGo();
    await expect(open1.result).resolves.toEqual({ ok: false, error: "no-speech" });
    expect(last().stop).not.toHaveBeenCalled();
    expect(last().abort).not.toHaveBeenCalled();
    last().onend!();
    await expect(open1.released).resolves.toBeUndefined();

    const waiting = listenJapanese();
    await vi.advanceTimersByTimeAsync(1);
    waiting.letGo();
    expect(speechSynthesis.cancel).toHaveBeenCalled();
    finishCue!();
    await vi.advanceTimersByTimeAsync(400);
    expect(FakeRecognition.made).toHaveLength(1);
    await expect(waiting.released).resolves.toBeUndefined();
  });

  it("skips all that on older versions", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) Version/26.5 Safari/604.1", platform: "iPhone", maxTouchPoints: 5 });
    listenJapanese();
    expect(FakeRecognition.made).toHaveLength(1);
    expect(spoken).toEqual([]);
  });

  it("never opens the microphone when cancelled during the cue", async () => {
    const l = listenJapanese();
    await vi.advanceTimersByTimeAsync(1);
    l.abort();
    finishCue!();
    await vi.advanceTimersByTimeAsync(1000);
    expect(FakeRecognition.made).toHaveLength(0);
    await expect(l.result).resolves.toEqual({ ok: false, error: "aborted" });
    await expect(l.released).resolves.toBeUndefined();
  });
});
