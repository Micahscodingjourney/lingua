import type { PlayerInfo, PlayerScreen } from "../show";
import type { ScreenEvent } from "../theater";

/** A pretend player: time only moves when the test says so. */
export class FakeScreen implements PlayerScreen {
  t = 0;
  rate = 1;
  playing = false;
  disposed = false;
  /** Set to an empty list, plays and pauses are only reported at `catchUp`, as slowly as a real player likes. */
  late: ScreenEvent[] | null = null;
  private listener: (e: ScreenEvent) => void = () => {};
  private infoListener: () => void = () => {};
  private state: PlayerInfo = { ready: true, durationMs: null, needsTap: false, problem: null };
  on(l: (e: ScreenEvent) => void) {
    this.listener = l;
    return () => {};
  }
  info = () => this.state;
  onInfo = (l: () => void) => {
    this.infoListener = l;
    return () => {};
  };
  learn(patch: Partial<PlayerInfo>) {
    this.state = { ...this.state, ...patch };
    this.infoListener();
  }
  private report(e: ScreenEvent) {
    if (this.late) this.late.push(e);
    else this.listener(e);
  }
  catchUp() {
    for (let e = this.late?.shift(); e; e = this.late?.shift()) this.listener(e);
  }
  play() {
    if (this.playing) return;
    this.playing = true;
    this.report("playing");
  }
  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.report("paused");
  }
  seek(ms: number) {
    this.t = ms;
  }
  setRate(r: number) {
    this.rate = r;
  }
  now() {
    return this.t;
  }
  end() {
    this.playing = false;
    this.listener("ended");
  }
  dispose() {
    this.disposed = true;
  }
}

/** Just enough of localStorage, with a size limit. */
export function fakeStorage(limit = Infinity) {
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
