/**
 * Runs one sitting: follows the video line by line, holds it at a blank,
 * takes the answer, and lets it roll again. Knows nothing about React or
 * YouTube. It talks to a `Screen`, so the same code runs a YouTube player, one
 * of Lingua's own episodes, or a fake one in tests.
 */
import { climbIn, mergeLadders, type Ladder, type WordEvent } from "./ladder";
import { sameWords } from "./reels";
import type { Knows, Pace, WatchLine, WordState } from "./types";
import { weave, type LinePlan } from "./weave";

export type ScreenEvent = "playing" | "paused" | "ended";

/** Anything that can play. Times are milliseconds. */
export interface Screen {
  play(): void;
  pause(): void;
  seek(ms: number): void;
  setRate(rate: number): void;
  now(): number;
  on(listener: (e: ScreenEvent) => void): () => void;
}

export type Stage =
  /** Before the first play. */
  | "lobby"
  | "rolling"
  /** Paused by the learner. */
  | "held"
  /** Paused by us, at a blank. */
  | "asking"
  /** Paused by us: the next stretch of the script isn't ready yet. */
  | "waiting"
  | "credits";

export interface Ask {
  line: number;
  word: number;
  status: "open" | "close" | "miss" | "right" | "shown";
  /** Wrong answers so far. */
  tries: number;
  /** How many times the learner asked for more help. */
  hints: number;
  /** How many times the line was played again. */
  replays: number;
  /** The line is playing again before the learner answers. */
  replaying: boolean;
}

/** Something that happened to a word this sitting. */
export interface Turn {
  line: number;
  word: number;
  event: WordEvent;
  /** Answered from the list, not out loud. */
  picked?: true;
}

export interface TheaterState {
  stage: Stage;
  lines: readonly WatchLine[];
  plans: readonly LinePlan[];
  ladder: Ladder;
  pace: Pace;
  /** The line on now, or the last one that played. -1 before the first. */
  line: number;
  ask: Ask | null;
  /** Lines that have played to the end this sitting: their English comes off. */
  done: ReadonlySet<number>;
  /** The learner's correction, in ms, when subtitles run early (+) or late (-). */
  nudge: number;
  rate: number;
  /** After the credits, or while the film is held: a single line that is playing by itself. */
  clip: number | null;
  /** Everything that happened to words this sitting, in order. */
  turns: readonly Turn[];
}

export interface TheaterOptions {
  lines: readonly WatchLine[];
  /** The script is ready up to this moment. Infinity when all of it is. */
  readyUntil?: number;
  ladder?: Ladder;
  pace?: Pace;
  /** Words the learner studies on phrase cards. */
  studying?: ReadonlySet<string>;
  /** Everyday words they need no English for. */
  knows?: Knows;
  nudge?: number;
  /** Called for every step a word takes, to save it. */
  onWord?: (base: string, event: WordEvent, line: WatchLine) => void;
  /** Something to wait for before the video makes sound again, such as the microphone letting go. */
  beforePlay?: () => Promise<void> | null;
}

/** Stop a little after the line's last sound, but never inside the next line. */
const TAIL_MS = 220;
/** Start replays a little early, so the first sound isn't clipped. */
const LEAD_MS = 180;
/** Moving further than this between two looks at the clock means the learner jumped. */
const JUMP_MS = 1600;
/** How long an answer stays up before the video rolls on. */
export const CHEER_MS = 1100;
export const SHOWN_MS = 1600;
/** Hearing a line for the third time, it helps to hear it slower. */
export const SLOW_RATE = 0.75;
/** A player can take this long to report what it was told to do. */
export const ECHO_MS = 1500;

/** The line playing at `t`: the last one that has started. -1 before the first. */
export function lineAt(lines: readonly WatchLine[], t: number): number {
  let lo = 0;
  let hi = lines.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].start <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** Where to hold the video for a blank in this line. */
export function stopPoint(lines: readonly WatchLine[], i: number): number {
  const next = lines[i + 1]?.start ?? Infinity;
  return Math.min(lines[i].end + TAIL_MS, Math.max(next - 40, lines[i].start + 300));
}

export class Theater {
  private state: TheaterState;
  private listeners = new Set<() => void>();
  private detach: () => void;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastTick = 0;
  /** Lines before this one were skipped over, so they are neither finished nor asked. */
  private floor = 0;
  private startedAt: number | undefined;
  private readyUntil: number;
  /** Where the film was held when a single line started to play by itself. */
  private place: number | null = null;
  /** What the player was last told to do, by us or by a tap on the player itself. */
  private told: "playing" | "paused" = "paused";
  /** It has reported doing that. */
  private reported = true;
  /** We changed our mind before it had. Its first report can still come until then, and isn't the learner's doing. */
  private echoUntil = 0;
  /** Counts our plays and pauses, so a play that had to wait is dropped when a pause came first. */
  private turn = 0;
  private slow = false;
  /** The learner is looking at something else. */
  private away = false;
  /** What goes on by itself in a moment, or as soon as the learner is back. */
  private next: { run: () => void; ms: number } | null = null;

  constructor(
    private screen: Screen,
    private options: TheaterOptions,
  ) {
    const { lines, ladder = new Map(), pace = "join", studying, knows, nudge = 0 } = options;
    this.readyUntil = options.readyUntil ?? Infinity;
    this.state = { stage: "lobby", lines, plans: weave(lines, ladder, { pace, studying, knows }), ladder, pace, line: -1, ask: null, done: new Set(), nudge, rate: 1, clip: null, turns: [] };
    this.detach = screen.on((e) => this.onScreen(e));
  }

  getState = (): TheaterState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  dispose() {
    this.stay();
    this.detach();
    this.listeners.clear();
  }

  private set(patch: Partial<TheaterState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  // ---------- the clock ----------

  /** Video time, moved so that it lines up with the subtitles. */
  private now = () => this.screen.now() - this.state.nudge;
  private seekTo(ms: number) {
    this.lastTick = Math.max(0, ms);
    this.screen.seek(Math.max(0, ms + this.state.nudge));
  }
  private hold() {
    this.turn++;
    this.tell("paused");
    this.slowly(false);
  }
  private release() {
    const turn = ++this.turn;
    this.settleClock();
    const wait = this.options.beforePlay?.();
    if (!wait) return this.tell("playing");
    void wait.then(() => turn === this.turn && this.tell("playing"));
  }
  private tell(to: "playing" | "paused") {
    if (to !== this.told) {
      this.echoUntil = this.reported ? 0 : Date.now() + ECHO_MS;
      this.told = to;
      this.reported = false;
    }
    if (to === "playing") this.screen.play();
    else this.screen.pause();
  }
  /** Slow down for one line. The next pause brings the learner's own speed back. */
  private slowly(slow: boolean) {
    if (slow === this.slow) return;
    this.slow = slow;
    this.screen.setRate(slow ? Math.min(this.state.rate, SLOW_RATE) : this.state.rate);
  }

  /** Go on by itself after a moment. When the learner looks away first, that waits for them. */
  private soon(run: () => void, ms: number) {
    clearTimeout(this.timer);
    this.next = { run, ms };
    if (this.away) return;
    this.timer = setTimeout(() => {
      this.next = null;
      run();
    }, ms);
  }
  private stay() {
    clearTimeout(this.timer);
    this.next = null;
  }

  /**
   * The learner looks at something else, such as a panel or another app, or is
   * back. Meanwhile nothing makes a sound unless they ask for it.
   */
  setAway(away: boolean) {
    const was = this.away;
    this.away = away;
    if (away) {
      clearTimeout(this.timer);
      this.endClip();
      this.hush();
      this.pause();
    } else if (was && this.next) this.soon(this.next.run, this.next.ms);
    else if (was) this.rollIfReady();
  }

  /** The video starts again. If the learner moved it meanwhile, lines in between were not heard, so nothing is learned from them. */
  private settleClock() {
    const t = this.now();
    if (this.movedTo(t)) {
      const at = lineAt(this.state.lines, t);
      this.floor = Math.max(0, at);
      this.moveTo(at);
    }
    this.lastTick = t;
  }
  private movedTo = (t: number) => t < this.lastTick - 60 || t > this.lastTick + JUMP_MS * Math.max(1, this.state.rate);

  /** Look at the clock. Called many times a second while the video plays. */
  tick = () => {
    const { stage, lines, ask, clip } = this.state;
    if (clip !== null) {
      if (this.now() >= stopPoint(lines, clip)) this.endClip();
      return;
    }
    if (stage !== "rolling" && !ask?.replaying) return;
    const t = this.now();
    const jumped = this.movedTo(t);

    if (ask) {
      this.lastTick = t;
      if (t < stopPoint(lines, ask.line) && !jumped) return;
      this.hold();
      return this.set({ ask: { ...ask, replaying: false } });
    }
    if (jumped) return this.settleClock();
    this.lastTick = t;

    const at = Math.max(lineAt(lines, t), this.floor > 0 ? this.floor : -1);
    // Finish every line that ended since the last look. A blank stops the video even if we notice a moment late.
    for (let i = Math.max(this.state.line, this.floor, 0); i <= at; i++) {
      if (this.state.done.has(i)) continue;
      if (i === at && t < stopPoint(lines, i)) break;
      const word = this.state.plans[i].treatments.indexOf("say");
      if (word >= 0) return this.openAsk(i, word);
      this.finishLine(i);
    }
    this.moveTo(at);
    if (t >= this.readyUntil) {
      this.hold();
      this.set({ stage: "waiting" });
    }
  };

  private moveTo(line: number) {
    if (line !== this.state.line) this.set({ line });
  }

  private finishLine(i: number) {
    const { lines, plans, done } = this.state;
    if (done.has(i)) return;
    let ladder = this.state.ladder;
    const turns = [...this.state.turns];
    plans[i].treatments.forEach((t, word) => {
      const base = lines[i].words[word].base;
      if (!base || (t !== "english" && t !== "spot")) return;
      ladder = climbIn(ladder, base, t);
      turns.push({ line: i, word, event: t });
      this.options.onWord?.(base, t, lines[i]);
    });
    this.set({ done: new Set(done).add(i), ladder, turns });
  }

  // ---------- blanks ----------

  private openAsk(line: number, word: number) {
    this.hold();
    this.set({ stage: "asking", line, ask: { line, word, status: "open", tries: 0, hints: 0, replays: 0, replaying: false } });
  }

  /** The blank that is still waiting for an answer, if any. */
  open(): Ask | null {
    const { ask } = this.state;
    return ask && ask.status !== "right" && ask.status !== "shown" ? ask : null;
  }

  /** The learner said or typed something, and this is how close it was. */
  answer(verdict: "match" | "close" | "miss") {
    const ask = this.open();
    if (!ask) return;
    if (verdict === "match") return this.settle(ask, "right", ask.tries || ask.hints ? "helped" : "said");
    this.set({ ask: { ...ask, status: verdict, tries: ask.tries + 1 } });
  }

  /** Picked from a list. Right, but not said, so it counts as help. */
  pick(right: boolean) {
    const ask = this.open();
    if (!ask) return;
    if (right) this.settle(ask, "right", "helped", true);
    else this.set({ ask: { ...ask, status: "miss", tries: ask.tries + 1 } });
  }

  /** Give away a little more of the answer. */
  hint() {
    const ask = this.open();
    if (ask) this.set({ ask: { ...ask, hints: ask.hints + 1 } });
  }

  /** Show the answer, then play the line once more with the word in place. */
  reveal() {
    const ask = this.open();
    if (ask) this.settle(ask, "shown", "missed");
  }

  /** Not now: roll on without an answer. */
  skip() {
    const ask = this.open();
    if (!ask) return;
    this.settle(ask, "shown", "skipped");
    this.onward();
  }

  private settle(ask: Ask, status: "right" | "shown", event: WordEvent, picked?: true) {
    const line = this.state.lines[ask.line];
    const base = line.words[ask.word].base;
    if (base) {
      this.set({ ladder: climbIn(this.state.ladder, base, event), turns: [...this.state.turns, { line: ask.line, word: ask.word, event, ...(picked && { picked }) }] });
      this.options.onWord?.(base, event, line);
    }
    this.finishLine(ask.line);
    if (ask.replaying) this.hold();
    this.set({ ask: { ...ask, status, replaying: false } });
    this.replan(ask.line + 1);
    this.soon(() => (event === "missed" ? this.jump(this.state.ask?.line ?? ask.line) : this.onward()), status === "right" ? CHEER_MS : SHOWN_MS);
  }

  /** Leave the blank and roll on. */
  onward() {
    this.stay();
    if (this.state.stage !== "asking" || this.open()) return;
    this.roll();
  }

  // ---------- controls ----------

  /** Hear one line and nothing else: after the credits, or while the film is held. */
  playClip(i: number) {
    const { stage, lines, ask, clip } = this.state;
    if (!lines[i] || !["credits", "held", "asking"].includes(stage) || ask?.replaying) return;
    if (clip === null) this.place = stage === "credits" ? null : this.now();
    this.set({ clip: i });
    this.seekTo(lines[i].start - LEAD_MS);
    this.release();
  }
  endClip() {
    if (this.state.clip === null) return;
    this.hold();
    this.leaveClip();
  }
  /** Back to where the film was held. */
  private leaveClip() {
    this.set({ clip: null });
    if (this.place !== null) this.seekTo(this.place);
  }

  private roll() {
    this.set({ stage: "rolling", ask: null, clip: null });
    this.release();
  }
  /** The script has caught up. */
  private rollIfReady() {
    if (this.state.stage === "waiting" && !this.away && this.now() < this.readyUntil) this.roll();
  }

  play() {
    if (this.state.stage === "asking") return;
    if (this.state.clip !== null) this.leaveClip();
    this.roll();
  }

  pause() {
    if (this.state.stage !== "rolling") return;
    this.hold();
    this.set({ stage: "held" });
  }

  /** Hear a line again: the blank's line while asking (slower the second time), otherwise the current one. */
  again() {
    const { line, lines, ask } = this.state;
    if (ask) {
      if (!this.open()) return;
      this.slowly(ask.replays > 0);
      this.seekTo(lines[ask.line].start - LEAD_MS);
      this.set({ ask: { ...ask, replays: ask.replays + 1, replaying: true } });
      this.release();
    } else if (line >= 0) this.jump(line);
  }

  /** Stop playing the blank's line again: the learner is ready to answer. */
  hush() {
    const { ask } = this.state;
    if (!ask?.replaying) return;
    this.hold();
    this.set({ ask: { ...ask, replaying: false } });
  }

  jump(i: number) {
    const { lines } = this.state;
    if (!lines[i]) return;
    this.stay();
    this.floor = i;
    this.set({ line: i });
    this.seekTo(lines[i].start - LEAD_MS);
    this.roll();
  }

  finish() {
    this.stay();
    this.hold();
    this.set({ stage: "credits", ask: null, clip: null });
  }

  setRate(rate: number) {
    if (rate === this.state.rate) return;
    this.slow = false;
    this.screen.setRate(rate);
    this.set({ rate });
  }

  /** What the learner knew before this sitting, once the server has told us. */
  meet(known: Iterable<WordState>) {
    this.set({ ladder: mergeLadders(this.state.ladder.values(), known) });
    this.replan(this.state.line + 1);
  }

  setPace(pace: Pace) {
    this.set({ pace });
    this.replan(this.state.line + 1);
  }
  setKnows(knows: Knows) {
    this.options.knows = knows;
    this.replan(this.state.line + 1);
  }

  /** The learner knows this word already: no more English on it, and hardly any blanks. */
  know(line: number, word: number) {
    const l = this.state.lines[line];
    const base = l?.words[word]?.base;
    if (!base) return;
    this.set({ ladder: climbIn(this.state.ladder, base, "known") });
    this.options.onWord?.(base, "known", l);
    this.replan(this.state.line + 1);
  }

  setNudge(nudge: number) {
    this.set({ nudge });
    this.lastTick = this.now();
  }

  /** More of the script arrived. What already played keeps its plan, wherever it now sits in the list. */
  setLines(lines: readonly WatchLine[], readyUntil: number) {
    const { lines: old, plans, done, line, ask } = this.state;
    const place = new Map(lines.map((l, i) => [l.start, i]));
    const moved = (i: number) => (i < 0 ? -1 : (place.get(old[i].start) ?? lineAt(lines, old[i].start)));
    const kept: LinePlan[] = lines.map((l) => ({ treatments: l.words.map(() => "plain" as const), focus: null }));
    plans.forEach((p, i) => {
      const to = moved(i);
      if (i <= line && to >= 0 && sameWords(lines[to], old[i])) kept[to] = p;
    });
    this.readyUntil = readyUntil;
    this.floor = this.floor < old.length ? Math.max(0, moved(this.floor)) : this.floor;
    // A corrected line can have other words: then the blank and what happened to its words no longer point anywhere.
    const same = (t: { line: number; word: number }) => lines[moved(t.line)]?.words[t.word]?.text === old[t.line].words[t.word]?.text;
    const turns = this.state.turns.filter(same).map((t) => ({ ...t, line: moved(t.line) }));
    const lost = !!ask && !same(ask);
    if (lost) this.hold();
    this.set({
      lines,
      plans: kept,
      done: new Set([...done].map(moved)),
      line: moved(line),
      ask: ask && !lost ? { ...ask, line: moved(ask.line) } : null,
      ...(lost ? { stage: "held" } : {}),
      turns,
    });
    this.replan(this.state.line + 1);
    // We had stopped the film for that blank, so play the line again as it is now.
    if (lost) this.soon(() => this.jump(this.state.line), 0);
    this.rollIfReady();
  }
  /** Nothing more of the script is coming. */
  get complete() {
    return this.readyUntil === Infinity;
  }

  private replan(from: number) {
    const { lines, ladder, pace, plans } = this.state;
    const plan = weave(lines, ladder, { pace, studying: this.options.studying, knows: this.options.knows, from: Math.min(from, plans.length), previous: plans, startedAt: this.startedAt });
    this.set({ plans: plan });
  }

  // ---------- what the player did by itself ----------

  private onScreen(e: ScreenEvent) {
    const { stage, line, clip, ask } = this.state;
    if (e === "ended") {
      this.told = "paused";
      this.reported = true;
      this.slowly(false);
      if (clip !== null) {
        // The last line, played by itself. Going back from the very end would start the film.
        this.leaveClip();
        this.echoUntil = Date.now() + ECHO_MS;
        return this.screen.pause();
      }
      if (stage === "rolling" && line >= 0) this.finishLine(line);
      this.stay();
      return this.set({ stage: "credits", ask: null });
    }

    const ours = e === this.told;
    if (!ours && Date.now() < this.echoUntil) {
      if (e === "playing") this.screen.pause();
      return;
    }
    this.told = e;
    this.reported = true;

    if (e === "playing") {
      this.startedAt ??= Math.max(0, this.now());
      if (clip !== null) return;
      if (stage === "asking") {
        // Pressing play on the video itself while a blank is open means "not now".
        if (ours || ask?.replaying) return;
        if (this.open()) this.skip();
        else this.onward();
      } else if (stage !== "rolling") {
        this.settleClock();
        this.set({ stage: "rolling" });
      }
    } else if (!ours) {
      // The learner stopped it on the video itself.
      if (clip !== null) this.leaveClip();
      else if (ask?.replaying) this.hush();
      else if (stage === "rolling") this.set({ stage: "held" });
    }
  }
}
