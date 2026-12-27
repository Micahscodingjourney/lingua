import { beforeEach, describe, expect, it, vi } from "vitest";
import { SceneScreen } from "../sceneScreen";

/** An audio element, as far as the screen needs one. */
class FakeAudio extends EventTarget {
  paused = true;
  ended = false;
  currentTime = 0;
  playbackRate = 1;
  preservesPitch = false;
  preload = "";
  src = "";
  refuse = false;
  load() {}
  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }
  async play() {
    if (this.refuse) throw Object.assign(new Error("tap first"), { name: "NotAllowedError" });
    this.paused = false;
    this.dispatchEvent(new Event("playing"));
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
}

let audio: FakeAudio;
let time: number;
let events: string[];
let screen: SceneScreen;
beforeEach(() => {
  audio = new FakeAudio();
  time = 0;
  events = [];
  screen = new SceneScreen("/audio/park.mp3", { title: "公園", channel: "Lingua", durationMs: 54_000 }, audio as unknown as HTMLAudioElement, () => time);
  screen.on((e) => events.push(e));
});

describe("a scene's screen", () => {
  it("is ready once the sound is known, and says what it shows from the start", () => {
    expect(screen.info()).toMatchObject({ title: "公園", durationMs: 54_000, ready: false });
    audio.dispatchEvent(new Event("loadedmetadata"));
    expect(screen.info().ready).toBe(true);
  });

  it("plays, pauses and ends", async () => {
    screen.play();
    await Promise.resolve();
    screen.pause();
    audio.ended = true;
    audio.dispatchEvent(new Event("pause"));
    audio.dispatchEvent(new Event("ended"));
    expect(events).toEqual(["playing", "paused", "ended"]);
  });

  it("counts on between two reports of the place, but not far", () => {
    screen.play();
    audio.currentTime = 2;
    expect(screen.now()).toBe(2000);
    time = 50;
    expect(screen.now()).toBe(2050);
    time = 900;
    expect(screen.now()).toBe(2120);
    screen.setRate(0.75);
    audio.currentTime = 2.2;
    expect(screen.now()).toBe(2200);
    time = 940;
    expect(screen.now()).toBe(2230);
    screen.pause();
    expect(screen.now()).toBe(2200);
  });

  it("jumps", () => {
    screen.seek(12_500);
    expect(audio.currentTime).toBe(12.5);
    expect(screen.now()).toBe(12_500);
  });

  it("asks for a tap when the browser refuses to play", async () => {
    audio.refuse = true;
    screen.play();
    await vi.waitFor(() => expect(screen.info().needsTap).toBe(true));
    audio.refuse = false;
    screen.play();
    expect(screen.info().needsTap).toBe(false);
  });

  it("warms up inside a tap without telling anyone", async () => {
    vi.useFakeTimers();
    screen.prime();
    await vi.runAllTimersAsync();
    expect(audio.paused).toBe(true);
    expect(events).toEqual([]);
    screen.play();
    expect(events).toEqual(["playing"]);
    vi.useRealTimers();
  });

  it("keeps playing when the film starts while warming up", async () => {
    vi.useFakeTimers();
    screen.prime();
    screen.play();
    await vi.runAllTimersAsync();
    expect(audio.paused).toBe(false);
    expect(events).toContain("playing");
    vi.useRealTimers();
  });

  it("reports a sound that can't be loaded", () => {
    audio.dispatchEvent(new Event("error"));
    expect(screen.info().problem).toBe("failed");
  });
});
