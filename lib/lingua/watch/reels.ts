/**
 * Keeps the script ready a little ahead of the learner.
 *
 * The video is divided into reels of 45 seconds. A pasted transcript is there
 * from the start. Otherwise each reel is listened to shortly before it is
 * needed. Either way, meanings that fit each sentence arrive afterwards and
 * replace the quick ones.
 */
import type { RawLine, WatchLine } from "./types";
import { WatchError } from "./client";

export const REEL_MS = 45_000;
/** How many reels to keep ready beyond the one that is playing. */
const AHEAD = 2;
/** Wait this long before asking again when the service is busy. */
const RETRY_MS = [3_000, 8_000, 20_000];
/** The server explains this many lines at a time. */
const MAX_EXPLAINED = 60;

export interface ReelsState {
  lines: readonly WatchLine[];
  /** From where the learner is, the script is ready up to this moment. Infinity when nothing more is coming. */
  readyUntil: number;
  /** Set when a reel couldn't be prepared and trying again won't help. */
  problem: string | null;
}

export interface ReelsOptions {
  /** Listens to one reel. Leave out when `script` is given. */
  listen?: (reel: number) => Promise<WatchLine[]>;
  /** The whole script, already split into words. */
  script?: readonly WatchLine[];
  /** Better meanings for a few lines. */
  explain?: (lines: RawLine[]) => Promise<WatchLine[]>;
  onChange: (state: ReelsState) => void;
  wait?: (ms: number) => Promise<void>;
}

const toRaw = (l: WatchLine): RawLine => ({ start: l.start, end: l.end, text: l.words.map((w) => w.text).join("") });

export class Reels {
  private heard = new Map<number, readonly WatchLine[]>();
  private listening = new Set<number>();
  private explained = new Set<number>();
  private durationMs = Infinity;
  private position = 0;
  private problem: string | null = null;
  private closed = false;
  /** Meanings can't be improved right now (no key, limit reached): stop asking. */
  private explainOff = false;

  constructor(private options: ReelsOptions) {
    if (options.script) {
      for (const line of options.script) {
        const reel = Math.floor(line.start / REEL_MS);
        this.heard.set(reel, [...(this.heard.get(reel) ?? []), line]);
      }
    }
  }

  get state(): ReelsState {
    const lines = [...this.heard.entries()].sort((a, b) => a[0] - b[0]).flatMap(([, l]) => l);
    return { lines, readyUntil: this.readyUntil(), problem: this.problem };
  }

  private last = () => (this.durationMs === Infinity ? Infinity : Math.max(0, Math.ceil(this.durationMs / REEL_MS) - 1));

  private readyUntil(): number {
    if (this.options.script) return Infinity;
    let reel = Math.floor(this.position / REEL_MS);
    if (!this.heard.has(reel)) return this.position;
    while (this.heard.has(reel)) reel++;
    return reel > this.last() ? Infinity : reel * REEL_MS;
  }

  /** The player knows how long the video is, so we don't listen past its end. */
  setDuration(ms: number) {
    if (ms > 0 && ms !== this.durationMs) {
      this.durationMs = ms;
      this.changed();
    }
  }

  /** The learner is here now. Get what is missing around this moment. */
  moveTo(ms: number) {
    const before = Math.floor(this.position / REEL_MS);
    this.position = Math.max(0, ms);
    const reel = Math.floor(this.position / REEL_MS);
    if (reel !== before) this.changed();
    void this.fill();
  }

  /** Try again after a problem. */
  retry() {
    this.problem = null;
    this.changed();
    void this.fill();
  }

  close() {
    this.closed = true;
  }

  private changed() {
    if (!this.closed) this.options.onChange(this.state);
  }

  private async fill() {
    const from = Math.floor(this.position / REEL_MS);
    const until = Math.min(from + AHEAD, this.last());
    for (let reel = from; reel <= until; reel++) {
      if (this.closed || this.problem) return;
      if (this.heard.has(reel)) void this.explain(reel);
      else if (this.options.script) this.heard.set(reel, []);
      else if (!this.listening.has(reel)) {
        // One new reel at a time keeps the first one quick; the next starts when it lands.
        if (this.listening.size) return;
        await this.hear(reel);
      }
    }
  }

  private async hear(reel: number) {
    const { listen, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = this.options;
    if (!listen) return;
    this.listening.add(reel);
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          const lines = await listen(reel);
          this.heard.set(reel, lines);
          break;
        } catch (e) {
          const code = e instanceof WatchError ? e.code : "internal_error";
          const passing = ["listen_busy", "listen_failed", "offline", "internal_error"].includes(code);
          if (!passing || attempt >= RETRY_MS.length) {
            this.problem = code;
            break;
          }
          await wait(RETRY_MS[attempt]);
          if (this.closed) return;
        }
      }
    } finally {
      this.listening.delete(reel);
    }
    this.changed();
    void this.fill();
  }

  private async explain(reel: number) {
    const { explain } = this.options;
    const lines = this.heard.get(reel);
    if (!explain || this.explainOff || this.explained.has(reel) || !lines?.length) return;
    this.explained.add(reel);
    try {
      const better = new Map((await explain(lines.slice(0, MAX_EXPLAINED).map(toRaw))).map((l) => [l.start, l]));
      const now = this.heard.get(reel) ?? lines;
      // The words must be the same, or places in the line would shift under the player.
      this.heard.set(reel, now.map((l) => (better.get(l.start)?.words.length === l.words.length ? better.get(l.start)! : l)));
      this.changed();
    } catch (e) {
      if (e instanceof WatchError && (e.status === 429 || e.status === 503)) this.explainOff = true;
      else this.explained.delete(reel);
    }
  }
}
