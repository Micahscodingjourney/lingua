/**
 * Keeps the script ready a little ahead of the learner.
 *
 * The video is divided into reels of 45 seconds. A pasted transcript is there
 * from the start. Otherwise each reel is listened to shortly before it is
 * needed. Either way, meanings that fit each sentence arrive afterwards and
 * replace the quick ones.
 */
import type { Fix, RawLine, WatchLine } from "./types";
import { WatchError } from "./client";

export const REEL_MS = 45_000;
/** How many reels to keep ready beyond the one that is playing. */
const AHEAD = 2;
/** Wait this long before asking again when something went wrong. */
const RETRY_MS = [3_000, 8_000, 20_000];
/** The server explains this many lines at a time. */
const MAX_EXPLAINED = 60;
/** Heard again, a line can start a little earlier or later than when it was corrected. */
const SAME_LINE_MS = 500;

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
  /** Splits corrected lines into words. */
  split?: (lines: RawLine[]) => Promise<WatchLine[]>;
  /** The learner's corrections of lines from `listen`, newest first. */
  fixes?: readonly Fix[];
  onChange: (state: ReelsState) => void;
  wait?: (ms: number) => Promise<void>;
}

/** Same words in the same places. Only their readings and meanings may differ. */
export const sameWords = (a: WatchLine, b: WatchLine) => a.words.length === b.words.length && a.words.every((w, i) => w.text === b.words[i].text);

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

  /**
   * Correct one line. Taken out, it stays in the list without words, so that
   * the lines after it keep their places while the film plays.
   */
  async fix({ start, text }: Fix) {
    const reel = Math.floor(start / REEL_MS);
    const at = (this.heard.get(reel) ?? []).findIndex((l) => l.start === start);
    if (at < 0) return;
    const put = (line: WatchLine) => {
      this.heard.set(reel, this.heard.get(reel)!.map((l) => (l.start === start ? line : l)));
      this.changed();
    };
    const old = this.heard.get(reel)![at];
    const [fixed] = await this.split([{ start, end: old.end, text }]);
    put(fixed);
    if (!text || !this.options.explain || this.explainOff) return;
    // Meanings depend on what is said around it.
    const near = this.heard.get(reel)!.slice(Math.max(0, at - 1), at + 2).filter((l) => l.words.length);
    const better = (await this.options.explain(near.map(toRaw)).catch(() => [])).find((l) => l.start === start);
    // Corrected again in the meantime?
    if (better && this.heard.get(reel)![at] === fixed && sameWords(better, fixed)) put(better);
  }

  private async split(raw: RawLine[]): Promise<WatchLine[]> {
    const spoken = raw.filter((l) => l.text);
    // Without the server a line can still be read, just not tapped.
    const whole = () => spoken.map((l) => ({ start: l.start, end: l.end, words: [{ text: l.text }] }));
    const done = new Map((spoken.length && this.options.split ? await this.options.split(spoken).catch(whole) : whole()).map((l) => [l.start, l]));
    return raw.map((l) => done.get(l.start) ?? { start: l.start, end: l.end, words: [] });
  }

  /** Put earlier corrections into lines that were just heard. */
  private async mend(lines: WatchLine[]): Promise<WatchLine[]> {
    const wrong = new Map<number, RawLine>();
    for (const fix of this.options.fixes ?? []) {
      const near = lines.reduce<WatchLine | null>((best, l) => (!best || Math.abs(l.start - fix.start) < Math.abs(best.start - fix.start) ? l : best), null);
      // The first correction of a line is the newest.
      if (near && Math.abs(near.start - fix.start) <= SAME_LINE_MS && !wrong.has(near.start)) wrong.set(near.start, { start: near.start, end: near.end, text: fix.text });
    }
    if (!wrong.size) return lines;
    const mended = new Map((await this.split([...wrong.values()])).map((l) => [l.start, l]));
    return lines.map((l) => mended.get(l.start) ?? l);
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

  private wait(ms: number): Promise<void> {
    return this.options.wait?.(ms) ?? new Promise((r) => setTimeout(r, ms));
  }

  private async hear(reel: number) {
    const { listen } = this.options;
    if (!listen) return;
    this.listening.add(reel);
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          this.heard.set(reel, await this.mend(await listen(reel)));
          break;
        } catch (e) {
          const code = e instanceof WatchError ? e.code : "internal_error";
          const passing = ["listen_busy", "listen_failed", "offline", "internal_error"].includes(code);
          if (!passing || attempt >= RETRY_MS.length) {
            this.problem = code;
            break;
          }
          await this.wait(RETRY_MS[attempt]);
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
    // Asked for once, however it ends: the quick meanings are fine to go on with.
    this.explained.add(reel);
    const spoken = lines.filter((l) => l.words.length).slice(0, MAX_EXPLAINED);
    if (!spoken.length) return;
    for (let attempt = 0; ; attempt++) {
      try {
        const better = new Map((await explain(spoken.map(toRaw))).map((l) => [l.start, l]));
        const now = this.heard.get(reel) ?? lines;
        // The words must be the same, or places in the line would shift under the player.
        this.heard.set(reel, now.map((l) => (better.has(l.start) && sameWords(better.get(l.start)!, l) ? better.get(l.start)! : l)));
        this.changed();
        return;
      } catch (e) {
        const code = e instanceof WatchError ? e.code : "internal_error";
        if (code === "daily_limit" || code === "meanings_not_set_up") this.explainOff = true;
        const passing = ["meanings_busy", "offline", "internal_error"].includes(code);
        if (!passing || attempt >= RETRY_MS.length) return;
        await this.wait(RETRY_MS[attempt]);
        if (this.closed || this.explainOff) return;
      }
    }
  }
}
