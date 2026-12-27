/**
 * Listens for the missing word. Opens the microphone by itself when the video
 * stops at a blank, inks in beats while the learner is still talking, and
 * tells the theater how it went. When a browser can't or won't listen, it
 * says so once and the screen offers words to pick from instead.
 */
import type { ListenOptions, Listening } from "@/lib/speech";
import { matchSpoken, type SpokenMatch, type SpokenTarget } from "@/lib/speech/match";
import type { Theater } from "./theater";
import { kanaOf } from "./weave";

export type Mic = "off" | "starting" | "listening" | "checking";
export type Cannot = "unsupported" | "denied" | "network" | "silent";
/** What came of listening at this blank. `cannot`: it was here that speaking stopped working. */
export type EarNote = { kind: "silence" } | { kind: "cannot" } | { kind: "heard"; text: string; close: boolean };

export interface EarState {
  mic: Mic;
  /** Which beats of the word were heard, in order. */
  hits: readonly boolean[];
  note: EarNote | null;
  /** Why speaking doesn't work here. */
  cannot: Cannot | null;
}

export interface EarOptions {
  listen: (options: ListenOptions) => Listening;
  /** Readings for kanji the recogniser wrote. */
  toKana: (texts: string[]) => Promise<string[]>;
  supported: boolean;
  /** The learner wants to speak in this sitting. */
  on: boolean;
  onRight?: () => void;
  onWrong?: () => void;
}

/** Let the video go quiet before listening, so it doesn't hear itself. */
const OPEN_MS = 260;
/** Time to read what was heard before the next try. */
const READ_MS = 1300;
/** After this many misses the learner decides what happens next. */
export const TRIES = 2;
const MAX_SILENCES = 2;
/** Turns in a row without a sound, over all blanks. By then it's the microphone, not the learner. */
const DEAF_AFTER = 3;
const MAX_FAILURES = 2;

export class Ear {
  private state: EarState;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listening: Listening | null = null;
  private busy: Promise<void> | null = null;
  private blank: string | null = null;
  private wasReplaying = false;
  private silences = 0;
  private deafTurns = 0;
  /** Browsers that want a tap each time refuse to open by themselves. After two refusals, wait for the tap. */
  private refusals = 0;
  private networkFailures = 0;
  /** The learner is reading a panel, or in another app. */
  private away = false;
  /** What they chose for this blank, against the usual. */
  private choice: "say" | "pick" | null = null;
  private stop: () => void;

  constructor(
    private theater: Theater,
    private options: EarOptions,
  ) {
    this.state = { mic: "off", hits: [], note: null, cannot: options.supported ? null : "unsupported" };
    this.stop = theater.subscribe(this.follow);
  }

  getState = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private set(patch: Partial<EarState>) {
    this.state = { ...this.state, ...patch };
    for (const l of [...this.listeners]) l();
  }

  /** Resolves when the microphone is free and the video can play again. Null when it already is. */
  free = () => this.busy;

  /** Speaking is wanted and possible. */
  get speaking() {
    return this.options.on && !this.state.cannot;
  }
  /** The learner picks this word from a list: by choice, after a few misses, or because speaking doesn't work here. */
  get picking() {
    const ask = this.theater.open();
    if (!ask) return false;
    if (!this.speaking) return true;
    return this.choice ? this.choice === "pick" : ask.tries >= TRIES;
  }
  /** For this blank only. */
  choose(way: "say" | "pick") {
    this.choice = way;
    if (way === "say") return this.tap();
    this.close();
    this.set({ note: null });
  }
  setOn(on: boolean) {
    this.options.on = on;
    this.choice = null;
    if (!on) this.close();
    // Someone who switches it back on wants another try, whatever went wrong before.
    if (on && this.state.cannot !== "unsupported") this.set({ cannot: null });
    this.refusals = this.networkFailures = this.deafTurns = 0;
    this.set({});
    if (on && this.theater.open()) this.soon(OPEN_MS);
  }

  /** Don't listen while the learner is looking at something else. */
  setAway(away: boolean) {
    if (away === this.away) return;
    this.away = away;
    if (away) this.close();
    else if (this.theater.open()) this.soon(OPEN_MS);
  }

  /** Follow the theater: listen at a blank, be quiet while the line plays again. */
  private follow = () => {
    const ask = this.theater.open();
    const blank = ask && `${ask.line}:${ask.word}`;
    if (blank !== this.blank) {
      this.blank = blank;
      this.choice = null;
      this.wasReplaying = false;
      this.close();
      if (!blank) return;
      this.silences = 0;
      this.set({ hits: [], note: null });
      this.soon(OPEN_MS);
      return;
    }
    if (!ask || ask.replaying === this.wasReplaying) return;
    this.wasReplaying = ask.replaying;
    if (ask.replaying) this.close();
    else this.soon(OPEN_MS);
  };

  private soon(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      // While the line plays again, the microphone would hear the video.
      if (this.theater.open()?.replaying || this.away || this.picking || this.refusals >= MAX_FAILURES) return;
      void this.open(false);
    }, ms);
  }

  /** The microphone button. */
  tap() {
    if (this.state.cannot === "silent") this.set({ cannot: null });
    if (this.state.mic === "listening") return this.listening?.stop();
    if (this.state.mic !== "off" || !this.theater.open()) return;
    this.theater.hush();
    this.silences = 0;
    void this.open(true);
  }

  private target(): SpokenTarget | null {
    const ask = this.theater.open();
    if (!ask) return null;
    const { words } = this.theater.getState().lines[ask.line];
    const word = words[ask.word];
    return { text: word.text, reading: kanaOf(word) ?? word.text, words };
  }

  private async open(byTap: boolean) {
    const target = this.target();
    if (!target || this.listening) return;
    clearTimeout(this.timer);
    this.set({ mic: "starting", note: null });

    const show = (m: SpokenMatch) => this.set({ hits: m.units.map((u) => u.hit) });
    const mine = this.options.listen({
      // Learners may well say the whole line, and a longer hint is a stronger one.
      expect: [target.text, target.reading, target.words!.map((w) => w.text).join("")],
      // Heard it. No need to wait for the learner to go quiet.
      until: (heard) => matchSpoken(target, heard).verdict === "match",
      onStart: () => {
        this.refusals = 0;
        if (this.listening === mine) this.set({ mic: "listening" });
      },
      onInterim: (heard) => {
        if (this.listening !== mine) return;
        this.deafTurns = 0;
        const m = matchSpoken(target, heard);
        show(m);
        if (m.verdict === "match") this.right();
      },
    });
    this.listening = mine;
    const busy = mine.released.then(() => {
      if (this.busy === busy) this.busy = null;
    });
    this.busy = busy;

    const result = await mine.result;
    if (this.listening !== mine) return;
    if (!result.ok) {
      this.listening = null;
      this.set({ mic: "off" });
      return this.failed(result.error, byTap);
    }

    let m = matchSpoken(target, result.alternatives);
    if (m.verdict !== "match" && m.unread) {
      this.set({ mic: "checking" });
      const kana = await this.options.toKana(result.alternatives.slice(0, 5)).catch(() => []);
      if (this.listening !== mine) return;
      m = matchSpoken(target, result.alternatives, kana);
    }
    show(m);
    if (m.verdict === "match") return this.right();
    this.listening = null;
    this.set({ mic: "off", note: { kind: "heard", text: m.heard || result.alternatives[0], close: m.verdict === "close" } });
    this.options.onWrong?.();
    this.theater.answer(m.verdict);
    const tries = this.theater.open()?.tries ?? 0;
    if (tries >= TRIES) return;
    // Nearly there: say it again. Something else entirely: listen to the line again first.
    if (m.verdict === "close") this.soon(READ_MS);
    else {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.theater.again(), READ_MS);
    }
  }

  private right() {
    // The turn is ending by itself. Nothing it still says matters.
    this.listening = null;
    this.set({ mic: "off" });
    this.set({ hits: this.state.hits.map(() => true), note: null });
    this.options.onRight?.();
    this.theater.answer("match");
  }

  private failed(error: string, byTap: boolean) {
    switch (error) {
      case "no-speech":
        this.set({ note: { kind: "silence" } });
        // Some phones hear nothing for a while and never say so. Don't leave the learner talking to a wall.
        if (++this.deafTurns >= DEAF_AFTER) this.giveUp("silent");
        else if (++this.silences < MAX_SILENCES) this.soon(OPEN_MS);
        return;
      case "denied":
        // Without a tap this can simply mean "tap first".
        if (byTap) this.giveUp("denied");
        else this.refusals++;
        return;
      case "unsupported":
        this.giveUp("unsupported");
        return;
      case "network":
        if (++this.networkFailures >= MAX_FAILURES) this.giveUp("network");
        else this.soon(READ_MS);
    }
  }

  private giveUp(cannot: Cannot) {
    this.choice = null;
    this.set({ cannot, note: { kind: "cannot" } });
  }

  /** Let go of the microphone. */
  private close() {
    clearTimeout(this.timer);
    const mine = this.listening;
    this.listening = null;
    mine?.letGo();
    if (this.state.mic !== "off") this.set({ mic: "off" });
  }

  dispose() {
    this.stop();
    clearTimeout(this.timer);
    this.listening?.abort();
    this.listening = null;
    this.listeners.clear();
  }
}
