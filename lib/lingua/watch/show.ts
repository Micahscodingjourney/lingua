/**
 * One video, opened: finds its script, brings what the learner already
 * knows, keeps the next stretch ready, and saves what happens. The theater
 * runs the sitting itself.
 */
import { isSpeechSupported, listenJapanese } from "@/lib/speech";
import * as client from "./client";
import { Ear, type EarOptions } from "./ear";
import type { WordEvent } from "./ladder";
import * as memory from "./memory";
import { Reels, type ReelsOptions } from "./reels";
import { Saver } from "./saver";
import { Theater, type Screen } from "./theater";
import type { Fix, Knows, RawLine, WatchLine } from "./types";
import { videoUrl } from "./youtube";

export interface PlayerInfo {
  ready: boolean;
  durationMs: number | null;
  /** The browser won't start the video for us: the learner has to tap it. */
  needsTap: boolean;
  problem: "not-found" | "embedding-off" | "blocked" | "failed" | null;
}

/** A screen that also knows what it is showing. */
export interface PlayerScreen extends Screen {
  info(): PlayerInfo;
  onInfo(listener: () => void): () => void;
  /** Called inside the tap that starts the film, for browsers that only play sound after one. */
  prime?(): void;
  dispose(): void;
}

export interface ShowState {
  /** Empty until it has been looked up. */
  title: string;
  channel: string;
  durationMs: number | null;
  /**
   * - looking: asking the server what we have
   * - missing: no transcript, and nobody to listen to the video for us
   * - adults: Google can listen to it, but only for adults, and we haven't asked yet
   * - preparing: the first words are on their way
   * - ready: enough is there to start
   */
  script: "looking" | "missing" | "adults" | "preparing" | "ready";
  /** Why no more of the script is coming. A code from the server. */
  trouble: string | null;
  /** Lingua writes the script by listening, so its times can be a little off. */
  heard: boolean;
  /** Everyday words that get no English: the learner's choice, or else their level in Lingua. */
  knows: Knows;
  xp: number;
}

export interface ShowOptions {
  /** One of Lingua's own scenes: its script is built in. */
  lines?: readonly WatchLine[];
  title?: string;
  channel?: string;
  /** Start here, from a link that points into the video. */
  startMs?: number;
  /** Words the learner studies on phrase cards. */
  studying?: ReadonlySet<string>;
  api?: Pick<typeof client, "openVideo" | "saveVideo" | "lookUp" | "annotateQuick" | "annotateFull" | "listen">;
  ear?: Partial<EarOptions>;
}

/** Leaving this close to the end means the video was watched. */
const NEARLY_OVER_MS = 15_000;
/** Coming back starts a moment earlier, to find the thread again. */
const REWIND_MS = 3000;
/** How often to look where the learner is, to prepare what comes next. */
const LOOK_EVERY_MS = 500;

const codeOf = (e: unknown) => (e instanceof client.WatchError ? e.code : "internal_error");
/** The server hands lines back with their fields in another order, so compare what they say. */
const sameScript = (a: RawLine[], b: RawLine[]) => a.length === b.length && a.every((l, i) => l.start === b[i].start && l.end === b[i].end && l.text === b[i].text);
/** No Japanese word is this long, and the server has no room for one. */
const MAX_BASE = 60;

export class Show {
  readonly theater: Theater;
  readonly ear: Ear;
  private reels: Reels | null = null;
  private saver: Saver;
  private api: NonNullable<ShowOptions["api"]>;
  private state: ShowState = { title: "", channel: "", durationMs: null, script: "looking", trouble: null, heard: false, knows: 0, xp: 0 };
  private listeners = new Set<() => void>();
  private undo: (() => void)[] = [];
  private closed = false;
  private over = false;
  private lastLook = -Infinity;
  /** What has the learner's attention instead of the film. */
  private elsewhere = new Set<"panel" | "page">();
  /** The transcript the learner brought, if they did. */
  private pasted: RawLine[] | null = null;
  /** One that couldn't be prepared yet. Nobody should have to copy it twice. */
  private unread: { raw: RawLine[]; isNew: boolean } | null = null;
  /** Their corrections, when we wrote the subtitles by ear. Newest first. */
  private fixes: Fix[] = [];
  /** This device's place in the video, from last time. */
  private left: client.ShelfVideo | undefined;
  private from: number;
  /** The newest script wins, whichever is prepared first. */
  private scriptTurn = 0;

  constructor(
    readonly id: string,
    readonly screen: PlayerScreen,
    private options: ShowOptions = {},
  ) {
    this.api = options.api ?? client;
    this.left = memory.getLocalShelf().find((v) => v.id === id);
    const ladder = new Map(memory.getLocalWords().map((w) => [w.base, w]));
    const { pace, quiet, knows } = memory.getPrefs();
    this.theater = new Theater(screen, { lines: [], readyUntil: 0, ladder, pace, knows: knows ?? 0, studying: options.studying, onWord: this.onWord, beforePlay: () => this.ear.free() });
    this.ear = new Ear(this.theater, { listen: listenJapanese, toKana: client.toKana, supported: isSpeechSupported(), on: !quiet, ...options.ear });
    this.saver = new Saver({
      send: (body, leaving) => this.api.saveVideo(id, body, leaving),
      onXp: (xp) => this.set({ xp: this.state.xp + xp }),
      kept: memory.getUnsent(id),
      keep: (unsent) => memory.putUnsent(id, unsent),
    });
    this.from = options.startMs || this.resumeAt(this.left);
    if (this.from) screen.seek(this.from);
    this.state = { ...this.state, title: options.title || this.left?.title || "", channel: options.channel || this.left?.channel || "", durationMs: this.left?.durationMs ?? null, knows: knows ?? 0 };
    memory.putOnShelf(id, { title: options.title, channel: options.channel });
    this.undo.push(this.theater.subscribe(this.onTheater), screen.onInfo(this.onInfo));
    this.onInfo();
  }

  /** Words from the learner's phrase cards. */
  get studying() {
    return this.options.studying;
  }
  getState = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private set(patch: Partial<ShowState>) {
    if (this.closed) return;
    this.state = { ...this.state, ...patch };
    for (const l of [...this.listeners]) l();
  }

  private resumeAt(v: client.ShelfVideo | null | undefined): number {
    if (!v || (v.durationMs && v.positionMs > v.durationMs - NEARLY_OVER_MS)) return 0;
    return Math.max(0, v.positionMs - REWIND_MS);
  }

  // ---------- the script ----------

  /** Find the script and what the learner knows. */
  async open() {
    const { lines, startMs } = this.options;
    if (lines) {
      this.theater.setLines(lines, Infinity);
      this.set({ script: "ready" });
    }
    // A script kept on this device can start without waiting for the server.
    const mine = lines ? null : memory.getScript(this.id);
    if (mine) void this.useScript(mine, false);

    let saved: Awaited<ReturnType<typeof client.openVideo>> | null = null;
    let trouble: string | null = null;
    try {
      saved = await this.api.openVideo(this.id);
    } catch (e) {
      trouble = codeOf(e);
    }
    if (this.closed) return;
    const video = saved?.video;
    const nudge = this.saver.value("nudgeMs") ?? video?.nudgeMs;
    if (nudge) this.theater.setNudge(nudge);
    if (saved) {
      const { words, knows } = saved;
      this.theater.meet(words);
      if (memory.getPrefs().knows === null) this.knows(knows);
      if (video?.durationMs && !this.state.durationMs) this.set({ durationMs: video.durationMs });
      if (!video?.title) void this.learnTitle();
      else if (!this.state.title) this.set({ title: video.title, channel: video.channel });
      this.fixes = this.newest(video?.fixes ?? [], memory.getFixes(this.id));
      // The learner may have gone on somewhere else since. This device's place is only newer when the server hasn't heard of it.
      const place = this.resumeAt(video);
      if (video && !startMs && !this.saver.waiting("positionMs") && place !== this.from && this.theater.getState().stage === "lobby") this.screen.seek(place);
    }
    if (lines) return;
    const theirs = video?.script;
    if (mine) {
      // The same goes for the transcript.
      if (theirs?.length && !this.saver.waiting("script") && !sameScript(mine, theirs)) void this.useScript(theirs, false);
      else if (video && !theirs) this.saver.mark({ script: mine });
    } else if (theirs?.length) void this.useScript(theirs, false);
    else if (saved?.canListen) {
      if (memory.getPrefs().adult) this.listen();
      else this.set({ script: "adults" });
    } else this.set({ script: "missing", trouble });
    if (saved) void this.saver.flush();
  }

  /** Corrections from the server and from this device as one list. Of two for the same line, take the one that was made last. */
  private newest(theirs: Fix[], mine: Fix[]): Fix[] {
    const [first, second] = this.saver.waiting("fixes") ? [mine, theirs] : [theirs, mine];
    return [...first, ...second.filter((fix) => !first.some((f) => f.start === fix.start))];
  }

  /** The learner says they are 18 or older, so Google may listen for them from now on. */
  confirmAdult() {
    memory.setPrefs({ adult: true });
    this.listen();
  }

  /** The server doesn't have this video's name yet. Neither do we, when it was opened by its address. */
  private async learnTitle() {
    let { title, channel } = this.state;
    if (!title) {
      const found = await this.api.lookUp(videoUrl(this.id)).catch(() => null);
      if (!found?.title || this.closed) return;
      ({ title, channel } = found);
      this.set({ title, channel });
      memory.putOnShelf(this.id, { title, channel });
    }
    this.saver.mark({ title, channel });
  }

  /** Use a transcript: one the learner just pasted, or one from last time. */
  async useScript(raw: RawLine[], isNew = true) {
    const turn = ++this.scriptTurn;
    this.set({ script: "preparing", trouble: null, heard: false });
    let script: WatchLine[];
    try {
      script = await this.api.annotateQuick(raw);
    } catch (e) {
      if (turn !== this.scriptTurn) return;
      this.unread = { raw, isNew };
      return this.set({ script: "missing", trouble: codeOf(e) });
    }
    if (this.closed || turn !== this.scriptTurn) return;
    this.unread = null;
    this.pasted = raw;
    memory.putScript(this.id, raw);
    memory.putOnShelf(this.id, { hasScript: true });
    if (isNew) {
      this.saver.mark({ script: raw });
      void this.saver.flush();
    }
    this.load({ script });
  }

  private listen() {
    this.scriptTurn++;
    this.set({ script: "preparing", trouble: null, heard: true });
    this.pasted = null;
    this.load({ listen: (reel) => this.api.listen(this.id, reel), fixes: this.fixes });
  }

  private load(options: Pick<ReelsOptions, "script" | "listen" | "fixes">) {
    this.reels?.close();
    const update = () => {
      const { lines, readyUntil, problem } = reels.state;
      this.theater.setLines(lines, readyUntil);
      const started = this.theater.getState().stage !== "lobby";
      const enough = started || readyUntil > this.screen.now();
      this.set({ trouble: problem, script: enough ? "ready" : problem ? "missing" : "preparing" });
    };
    const reels = new Reels({ ...options, split: this.api.annotateQuick, explain: this.api.annotateFull, onChange: update });
    this.reels = reels;
    const { durationMs } = this.screen.info();
    if (durationMs) reels.setDuration(durationMs);
    update();
    reels.moveTo(this.screen.now());
  }

  /** Lingua's own scenes are right as they are. */
  get canFix() {
    return !!this.reels;
  }
  /** The learner corrects a line, or takes it out by leaving no text. */
  async fixLine(index: number, text: string) {
    const line = this.theater.getState().lines[index];
    if (!line || !this.reels) return;
    const fix: Fix = { start: line.start, text: text.trim() };
    if (this.pasted) {
      // The transcript is theirs, so correct it in place.
      this.pasted = this.pasted.flatMap((l) => (l.start !== fix.start ? [l] : fix.text ? [{ ...l, text: fix.text }] : []));
      memory.putScript(this.id, this.pasted);
      this.saver.mark({ script: this.pasted });
    } else {
      this.fixes = [fix, ...this.fixes.filter((f) => f.start !== fix.start)];
      memory.putFixes(this.id, this.fixes);
      this.saver.mark({ fixes: this.fixes });
    }
    void this.saver.flush();
    await this.reels.fix(fix);
  }

  /** Ask again for the part of the script that couldn't be prepared. */
  retry() {
    if (this.unread) return void this.useScript(this.unread.raw, this.unread.isNew);
    if (this.reels) return this.reels.retry();
    this.set({ script: "looking", trouble: null });
    void this.open();
  }

  // ---------- while it plays ----------

  /** Call on every frame while the video plays. */
  tick = () => {
    this.theater.tick();
    const at = performance.now();
    if (at - this.lastLook < LOOK_EVERY_MS) return;
    this.lastLook = at;
    this.reels?.moveTo(this.screen.now());
  };

  private knows(knows: Knows) {
    this.theater.setKnows(knows);
    this.set({ knows });
  }

  /** Change how this and every later sitting works. */
  setPrefs(patch: Partial<memory.Prefs>): memory.Prefs {
    if (patch.pace) this.theater.setPace(patch.pace);
    if (typeof patch.knows === "number") this.knows(patch.knows);
    if (patch.quiet !== undefined) this.ear.setOn(!patch.quiet);
    return memory.setPrefs(patch);
  }
  setNudge(nudge: number) {
    this.theater.setNudge(nudge);
    this.saver.mark({ nudgeMs: nudge });
  }

  private onWord = (base: string, event: WordEvent, line: WatchLine) => {
    if (base.length > MAX_BASE) return;
    const word = line.words.find((w) => w.base === base);
    // The dictionary form's own, where the line has another form of it.
    const { reading, meaning } = { ...word, ...word?.plain };
    this.saver.note({ base, event, atMs: line.start, ...(reading ? { reading } : {}), ...(meaning ? { meaning } : {}) });
  };

  private onInfo = () => {
    const { durationMs } = this.screen.info();
    if (!durationMs) return;
    this.reels?.setDuration(durationMs);
    if (durationMs === this.state.durationMs) return;
    this.set({ durationMs });
    memory.putOnShelf(this.id, { durationMs });
    this.saver.mark({ durationMs });
  };

  private onTheater = () => {
    const { stage, lines, done } = this.theater.getState();
    if (stage !== "credits") return void (this.over = false);
    if (this.over) return;
    this.over = true;
    const { durationMs } = this.screen.info();
    const at = this.screen.now();
    const finished = (this.theater.complete && done.has(lines.length - 1)) || (!!durationMs && at > durationMs - NEARLY_OVER_MS);
    this.save(finished);
    void this.saver.flush();
  };

  /** Remember the place and the words on this device, and queue them for the server. */
  private save(finished = false) {
    const { ladder, stage } = this.theater.getState();
    memory.putWords(ladder);
    if (stage === "lobby") return;
    const positionMs = finished ? 0 : Math.max(0, Math.round(this.screen.now()));
    const place = { positionMs, ...(finished ? { finished: true } : {}) };
    memory.putOnShelf(this.id, place);
    this.saver.mark(place);
  }

  private look(at: "panel" | "page", away: boolean) {
    if (away) this.elsewhere.add(at);
    else this.elsewhere.delete(at);
    this.theater.setAway(this.elsewhere.size > 0);
    this.ear.setAway(this.elsewhere.size > 0);
  }
  /** A panel opened over the film, or the last one closed. */
  setReading(reading: boolean) {
    this.look("panel", reading);
  }
  /** The learner goes to another tab or app, or leaves: hold everything, and save in case they don't come back. */
  away() {
    this.look("page", true);
    if (this.theater.getState().stage !== "credits") this.save();
    void this.saver.flush(true);
  }
  back() {
    this.look("page", false);
  }

  close() {
    this.away();
    this.closed = true;
    for (const u of this.undo) u();
    this.reels?.close();
    this.saver.dispose();
    this.ear.dispose();
    this.theater.dispose();
    this.screen.dispose();
    this.listeners.clear();
  }
}
