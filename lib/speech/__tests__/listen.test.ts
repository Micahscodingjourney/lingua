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

  it("only listens to one thing at a time", async () => {
    const first = listenJapanese();
    listenJapanese();
    await expect(first.result).resolves.toEqual({ ok: false, error: "aborted" });
  });
});
