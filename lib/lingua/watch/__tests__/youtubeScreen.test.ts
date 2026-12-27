import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScreenEvent } from "../theater";

/** A stand-in for YouTube's player: it reports its time only now and then, like the real one. */
class FakePlayer {
  static last: FakePlayer;
  seconds = 0;
  calls: string[] = [];
  data = { title: "", author: "" };
  constructor(
    public el: unknown,
    public options: { playerVars: Record<string, unknown>; events: Record<string, (e: { data?: unknown }) => void> },
  ) {
    FakePlayer.last = this;
  }
  fire(name: string, data?: unknown) {
    this.options.events[name]({ data });
  }
  playVideo = () => void this.calls.push("play");
  pauseVideo = () => void this.calls.push("pause");
  seekTo = (s: number) => void this.calls.push(`seek ${s}`);
  cueVideoById = (o: { startSeconds?: number }) => void this.calls.push(`cue ${o.startSeconds}`);
  setPlaybackRate = (r: number) => void this.calls.push(`rate ${r}`);
  getCurrentTime = () => this.seconds;
  getDuration = () => 120;
  getVideoData = () => this.data;
  unloadModule = (m: string) => void this.calls.push(`unload ${m}`);
  getIframe = () => ({ title: "" });
  destroy = () => void this.calls.push("destroy");
}

let at = 0;
async function open(startMs = 0) {
  const { YouTubeScreen } = await import("../youtubeScreen");
  const box = { append: () => {}, replaceChildren: () => {} } as unknown as HTMLElement;
  const screen = new YouTubeScreen(box, "aaaaaaaaaaa", startMs, () => at);
  const events: ScreenEvent[] = [];
  screen.on((e) => events.push(e));
  await Promise.resolve();
  await Promise.resolve();
  return { screen, events, player: FakePlayer.last };
}

beforeEach(() => {
  at = 0;
  vi.resetModules();
  vi.stubGlobal("window", { YT: { Player: FakePlayer }, location: { origin: "https://lingua.test" } });
  vi.stubGlobal("document", { createElement: () => ({ remove: () => {} }) });
});

describe("the YouTube player", () => {
  it("keeps the player's own captions out of the way and starts where asked", async () => {
    const { screen, player, events } = await open(42_500);
    expect(player.options.playerVars).toMatchObject({ playsinline: 1, cc_load_policy: 0, start: 42 });
    player.fire("onReady");
    expect(screen.info().ready).toBe(true);
    player.data = { title: "Walk", author: "Hana" };
    player.fire("onStateChange", 1);
    expect(player.calls).toContain("unload captions");
    expect(screen.info()).toMatchObject({ title: "Walk", channel: "Hana", durationMs: 120_000 });
    expect(events).toEqual(["playing"]);
  });

  it("remembers a tap on play that came before the player was ready", async () => {
    const { screen, player } = await open();
    screen.play();
    expect(player.calls).toEqual([]);
    player.fire("onReady");
    expect(player.calls).toEqual(["play"]);
  });

  it("doesn't start the video by moving to another place in the lobby", async () => {
    const { screen, player } = await open();
    player.fire("onReady");
    screen.seek(30_000);
    expect(player.calls).toEqual(["cue 30"]);
    expect(screen.now()).toBe(30_000);
  });

  it("counts on between the player's reports, but not far", async () => {
    const { screen, player } = await open();
    player.fire("onReady");
    player.fire("onStateChange", 1);
    player.seconds = 10;
    expect(screen.now()).toBe(10_000);
    at = 200;
    expect(screen.now()).toBe(10_200);
    at = 3000;
    expect(screen.now()).toBe(10_400);
    player.seconds = 10.3;
    // Never a small step back: the theater would take it for a jump.
    expect(screen.now()).toBe(10_400);
    at = 3200;
    expect(screen.now()).toBe(10_500);
  });

  it("stands still while paused", async () => {
    const { screen, player } = await open();
    player.fire("onReady");
    player.fire("onStateChange", 1);
    player.seconds = 10;
    screen.now();
    player.fire("onStateChange", 2);
    at = 5000;
    expect(screen.now()).toBe(10_000);
  });

  it("says where it is going right after a jump, not where it was", async () => {
    const { screen, player } = await open();
    player.fire("onReady");
    player.fire("onStateChange", 1);
    player.seconds = 12;
    screen.now();
    screen.seek(11_000);
    expect(player.calls.at(-1)).toBe("seek 11");
    at = 100;
    expect(screen.now()).toBe(11_000);
    player.seconds = 11.02;
    expect(screen.now()).toBe(11_020);
  });

  it("explains why a video can't play", async () => {
    const { screen, player } = await open();
    player.fire("onError", 150);
    expect(screen.info().problem).toBe("embedding-off");
    player.fire("onError", 100);
    expect(screen.info().problem).toBe("not-found");
    player.fire("onError", 5);
    expect(screen.info().problem).toBe("failed");
  });

  it("asks for a tap when the browser won't start the video by itself", async () => {
    const { screen, player } = await open();
    player.fire("onReady");
    player.fire("onAutoplayBlocked");
    expect(screen.info().needsTap).toBe(true);
    player.fire("onStateChange", 1);
    expect(screen.info().needsTap).toBe(false);
  });
});
