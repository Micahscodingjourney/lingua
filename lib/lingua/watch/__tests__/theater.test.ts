import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WordEvent } from "../ladder";
import { CHEER_MS, ECHO_MS, lineAt, SHOWN_MS, SLOW_RATE, stopPoint, Theater, type TheaterOptions } from "../theater";
import type { WatchLine, WatchWord } from "../types";
import { FakeScreen } from "./fakes";

const w = (text: string, base?: string, meaning?: string, reading?: string): WatchWord => ({ text, base, meaning, reading });
const park = w("公園", "公園", "park", "こうえん");
const dog = w("犬", "犬", "dog", "いぬ");
const is = w("です");
/** One line every four seconds, spoken for three. */
const script = (...rows: WatchWord[][]): WatchLine[] => rows.map((words, i) => ({ start: 1000 + i * 4000, end: 4000 + i * 4000, words }));

function open(options: TheaterOptions) {
  const screen = new FakeScreen();
  const words: [string, WordEvent][] = [];
  const theater = new Theater(screen, { ...options, onWord: (base, event) => words.push([base, event]) });
  /** Let the video play for a while, looking at the clock every 50 ms. */
  const roll = (ms: number) => {
    for (let passed = 0; passed < ms; passed += 50) {
      if (screen.playing) screen.t += 50 * screen.rate;
      theater.tick();
    }
  };
  return { screen, theater, words, roll, state: theater.getState };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

// Taped, then marked, then left blank. See weave.test.ts.
const PARK = script([park, is], [park, is], [park, is], [dog, is], [is]);

describe("following the video", () => {
  it("knows which line is on", () => {
    expect([0, 1000, 4500, 5000, 99_000].map((t) => lineAt(PARK, t))).toEqual([-1, 0, 0, 1, 4]);
  });

  it("stops just after a line, but never inside the next one", () => {
    expect(stopPoint(PARK, 0)).toBe(4220);
    const tight: WatchLine[] = [
      { start: 0, end: 2000, words: [is] },
      { start: 2000, end: 4000, words: [is] },
    ];
    expect(stopPoint(tight, 0)).toBe(1960);
  });

  it("moves through lines and takes the English off when each one is over", () => {
    const { theater, roll, state, words } = open({ lines: PARK });
    theater.play();
    expect(state().stage).toBe("rolling");
    roll(2000);
    expect(state()).toMatchObject({ line: 0 });
    expect(state().done.has(0)).toBe(false);
    roll(3500);
    expect(state().line).toBe(1);
    expect(state().done.has(0)).toBe(true);
    expect(words).toEqual([["公園", "english"]]);
    roll(3500);
    expect(words[1]).toEqual(["公園", "spot"]);
  });

  it("teaches nothing from lines the learner jumped over", () => {
    const { theater, roll, state, words, screen } = open({ lines: PARK, pace: "watch" });
    theater.play();
    roll(500);
    screen.seek(13_200);
    roll(200);
    expect(state().line).toBe(3);
    expect(words).toEqual([]);
  });

  it("teaches nothing when the learner drags the video somewhere else while it is paused", () => {
    const { theater, roll, state, words, screen } = open({ lines: PARK });
    theater.play();
    roll(500);
    screen.pause();
    screen.seek(13_200);
    screen.play();
    expect(state()).toMatchObject({ stage: "rolling", line: 3 });
    roll(200);
    expect(state().stage).toBe("rolling");
    expect(words).toEqual([]);
  });

  it("takes in what the learner already knew", () => {
    const { theater, state } = open({ lines: PARK });
    expect(state().plans[0].treatments[0]).toBe("english");
    theater.meet([{ base: "公園", rung: 4, seen: 9, said: 6, missed: 0 }]);
    expect(state().plans[0].treatments[0]).toBe("plain");
  });

  it("lets the learner correct subtitles that run early or late", () => {
    const { theater, roll, state } = open({ lines: PARK, nudge: 1000 });
    theater.play();
    roll(1900);
    expect(state().line).toBe(-1);
    roll(300);
    expect(state().line).toBe(0);
  });
});

function atBlank(options: Partial<TheaterOptions> = {}) {
  const h = open({ lines: PARK, ...options });
  h.theater.play();
  h.roll(12_500);
  return h;
}

describe("a blank", () => {
  it("holds the video right after the line, and waits", () => {
    const { state, screen, roll } = atBlank();
    expect(state().stage).toBe("asking");
    expect(state().ask).toMatchObject({ line: 2, word: 0, status: "open", tries: 0 });
    expect(screen.playing).toBe(false);
    expect(screen.t).toBeGreaterThanOrEqual(12_000);
    expect(screen.t).toBeLessThan(13_000);
    roll(60_000);
    expect(state().stage).toBe("asking");
  });

  it("rolls on by itself after a right answer", () => {
    const { theater, state, screen, words } = atBlank();
    theater.answer("match");
    expect(state().ask?.status).toBe("right");
    expect(words.at(-1)).toEqual(["公園", "said"]);
    vi.advanceTimersByTime(CHEER_MS + 10);
    expect(state()).toMatchObject({ stage: "rolling", ask: null });
    expect(screen.playing).toBe(true);
  });

  it("remembers what happened to each word, for the credits", () => {
    const { theater, state } = atBlank();
    theater.answer("match");
    expect(state().turns.map((t) => [t.line, t.word, t.event])).toEqual([
      [0, 0, "english"],
      [1, 0, "spot"],
      [2, 0, "said"],
    ]);
  });

  it("counts a second try or a hint as help", () => {
    const { theater, words, state } = atBlank();
    theater.answer("close");
    expect(state().ask).toMatchObject({ status: "close", tries: 1 });
    theater.answer("match");
    expect(words.at(-1)).toEqual(["公園", "helped"]);

    const hinted = atBlank();
    hinted.theater.hint();
    hinted.theater.answer("match");
    expect(hinted.words.at(-1)).toEqual(["公園", "helped"]);
  });

  it("plays the line again on request, then waits again", () => {
    const { theater, state, screen, roll } = atBlank();
    theater.answer("miss");
    theater.again();
    expect(state().ask).toMatchObject({ replaying: true, replays: 1, tries: 1 });
    expect(screen.t).toBe(9000 - 180);
    roll(6000);
    expect(state().ask).toMatchObject({ replaying: false, tries: 1 });
    expect(screen.playing).toBe(false);
  });

  it("plays the line slower the second time, and at the old speed afterwards", () => {
    const { theater, state, screen, roll } = atBlank();
    theater.again();
    expect(screen.rate).toBe(1);
    roll(6000);
    theater.again();
    expect(screen.rate).toBe(SLOW_RATE);
    expect(state().rate).toBe(1);
    roll(6000);
    theater.answer("match");
    vi.advanceTimersByTime(CHEER_MS + 10);
    expect(screen.rate).toBe(1);
  });

  it("brings the old speed back however the blank ends", () => {
    const slowly = () => {
      const h = atBlank();
      h.theater.again();
      h.roll(6000);
      h.theater.again();
      h.roll(500);
      expect(h.screen.rate).toBe(SLOW_RATE);
      return h;
    };
    const finished = slowly();
    finished.theater.finish();
    expect(finished.screen.rate).toBe(1);

    const corrected = slowly();
    corrected.theater.setLines(PARK.map((l, i) => (i === 2 ? { ...l, words: [is] } : l)), Infinity);
    vi.advanceTimersByTime(0);
    expect(corrected.state()).toMatchObject({ stage: "rolling", line: 2, ask: null });
    expect(corrected.screen.rate).toBe(1);

    const over = slowly();
    over.screen.end();
    expect(over.screen.rate).toBe(1);
  });

  it("can be answered while the line plays again", () => {
    const { theater, state, screen, roll } = atBlank();
    theater.again();
    roll(500);
    theater.answer("match");
    expect(screen.playing).toBe(false);
    vi.advanceTimersByTime(CHEER_MS + 10);
    expect(state().stage).toBe("rolling");
  });

  it("shows the answer when asked, then plays the line again without stopping", () => {
    const { theater, state, words, screen, roll } = atBlank();
    theater.reveal();
    expect(state().ask?.status).toBe("shown");
    expect(words.at(-1)).toEqual(["公園", "missed"]);
    vi.advanceTimersByTime(CHEER_MS + 10);
    expect(state().stage).toBe("asking");
    vi.advanceTimersByTime(SHOWN_MS);
    expect(state()).toMatchObject({ stage: "rolling", line: 2 });
    expect(screen.t).toBe(9000 - 180);
    roll(4500);
    expect(state()).toMatchObject({ stage: "rolling", line: 3 });
  });

  it("can be skipped without counting against the word", () => {
    const { theater, state, words } = atBlank();
    const before = state().ladder.get("公園");
    theater.skip();
    expect(state().stage).toBe("rolling");
    expect(state().ladder.get("公園")).toEqual(before);
    expect(words.at(-1)).toEqual(["公園", "skipped"]);
  });

  it("takes pressing play on the video itself as a skip", () => {
    const { screen, state } = atBlank();
    screen.play();
    expect(state()).toMatchObject({ stage: "rolling", ask: null });
  });

  it("isn't skipped by a player that reports the last replay late", () => {
    const { theater, state, screen } = atBlank();
    screen.late = [];
    theater.again();
    theater.hush();
    screen.catchUp();
    expect(state()).toMatchObject({ stage: "asking", ask: { status: "open", replaying: false } });
    expect(screen.playing).toBe(false);

    // A replay that never got to start leaves nothing behind.
    vi.advanceTimersByTime(ECHO_MS);
    screen.play();
    screen.catchUp();
    expect(state()).toMatchObject({ stage: "rolling", ask: null });
  });

  it("lets the learner stop the replay on the video itself", () => {
    const { theater, state, screen, roll } = atBlank();
    theater.again();
    roll(500);
    screen.pause();
    expect(state()).toMatchObject({ stage: "asking", ask: { status: "open", replaying: false } });
  });

  it("rolls on at once when they press play on the video after answering", () => {
    const { theater, state, screen } = atBlank();
    theater.answer("match");
    screen.play();
    expect(state()).toMatchObject({ stage: "rolling", ask: null });
    vi.advanceTimersByTime(CHEER_MS + 10);
    expect(state().stage).toBe("rolling");
  });

  it("ignores answers that arrive after it is settled", () => {
    const { theater, words } = atBlank();
    theater.answer("match");
    const count = words.length;
    theater.answer("match");
    theater.pick(true);
    theater.reveal();
    expect(words).toHaveLength(count);
  });

  it("accepts a choice, as help", () => {
    const { theater, state, words } = atBlank();
    theater.pick(false);
    expect(state().ask).toMatchObject({ status: "miss", tries: 1 });
    theater.pick(true);
    expect(words.at(-1)).toEqual(["公園", "helped"]);
    // The credits don't say it was said.
    expect(state().turns.at(-1)).toMatchObject({ event: "helped", picked: true });
  });
});

describe("controls", () => {
  it("tells the learner's pause from its own", () => {
    const { theater, screen, state, roll } = open({ lines: PARK });
    theater.play();
    roll(1500);
    screen.pause();
    expect(state().stage).toBe("held");
    screen.play();
    expect(state().stage).toBe("rolling");
    theater.pause();
    expect(state().stage).toBe("held");
  });

  it("jumps to a line without stopping at a blank just before it", () => {
    const { theater, state, roll } = open({ lines: PARK });
    theater.play();
    roll(500);
    theater.jump(3);
    expect(state().line).toBe(3);
    roll(300);
    expect(state()).toMatchObject({ stage: "rolling", line: 3 });
  });

  it("goes back to an earlier line and carries on from there", () => {
    const { theater, state, roll } = open({ lines: PARK, pace: "watch" });
    theater.play();
    roll(10_500);
    expect(state().line).toBe(2);
    theater.jump(0);
    roll(1000);
    expect(state().line).toBe(0);
    roll(4000);
    expect(state().line).toBe(1);
  });

  it("changes pace from the next line on", () => {
    const { theater, state, roll } = open({ lines: PARK });
    theater.play();
    roll(2000);
    theater.setPace("watch");
    roll(30_000);
    expect(state().stage).toBe("rolling");
    expect(state().plans.some((p) => p.treatments.includes("say"))).toBe(false);
  });

  it("rolls the credits when the video ends, or when the learner is done", () => {
    const a = open({ lines: PARK, pace: "watch" });
    a.theater.play();
    a.roll(19_000);
    a.screen.end();
    expect(a.state().stage).toBe("credits");
    const b = open({ lines: PARK });
    b.theater.play();
    b.theater.finish();
    expect(b.state().stage).toBe("credits");
    expect(b.screen.playing).toBe(false);
  });
});

describe("while the learner looks at something else", () => {
  it("holds the film, and leaves it to them to go on", () => {
    const { theater, state, screen, roll } = open({ lines: PARK });
    theater.play();
    roll(500);
    theater.setAway(true);
    expect(state().stage).toBe("held");
    theater.setAway(false);
    expect(state().stage).toBe("held");
    expect(screen.playing).toBe(false);
  });

  it("stops a replay, and a line playing by itself", () => {
    const { theater, state, screen, roll } = atBlank();
    theater.again();
    roll(500);
    theater.setAway(true);
    expect(screen.playing).toBe(false);
    expect(state().ask).toMatchObject({ status: "open", replaying: false });
    // Asked for, a line still plays: the panel for correcting it has a button for that.
    theater.playClip(0);
    expect(screen.playing).toBe(true);
    theater.setAway(true);
    expect(screen.playing).toBe(false);
    expect(state().clip).toBeNull();
  });

  it("rolls on after an answer only once they are back", () => {
    const { theater, state, screen } = atBlank();
    theater.answer("match");
    vi.advanceTimersByTime(CHEER_MS - 100);
    theater.setAway(true);
    vi.advanceTimersByTime(60_000);
    expect(state()).toMatchObject({ stage: "asking", ask: { status: "right" } });
    expect(screen.playing).toBe(false);
    theater.setAway(false);
    vi.advanceTimersByTime(CHEER_MS + 10);
    expect(state()).toMatchObject({ stage: "rolling", ask: null });
  });

  it("waits for them when the next piece of the script arrives", () => {
    const { theater, state, screen, roll } = open({ lines: PARK.slice(0, 2), readyUntil: 8500, pace: "watch" });
    theater.play();
    roll(12_000);
    theater.setAway(true);
    theater.setLines(PARK, Infinity);
    expect(state().stage).toBe("waiting");
    expect(screen.playing).toBe(false);
    theater.setAway(false);
    expect(state().stage).toBe("rolling");
  });

  it("goes where they ask, even from a panel", () => {
    const { theater, state, screen, roll } = open({ lines: PARK });
    theater.play();
    roll(6000);
    theater.setAway(true);
    theater.jump(0);
    theater.setAway(false);
    expect(state()).toMatchObject({ stage: "rolling", line: 0 });
    expect(screen.playing).toBe(true);
  });
});

describe("after the credits", () => {
  it("plays a single line again and stops there", () => {
    const { theater, screen, state, roll, words } = open({ lines: PARK, pace: "watch" });
    theater.play();
    roll(6000);
    theater.finish();
    const count = words.length;
    theater.playClip(0);
    expect(state()).toMatchObject({ stage: "credits", clip: 0 });
    expect(screen.playing).toBe(true);
    roll(5000);
    expect(state()).toMatchObject({ stage: "credits", clip: null });
    expect(screen.playing).toBe(false);
    expect(screen.t).toBeLessThan(5000);
    expect(words).toHaveLength(count);
  });

  it("goes back into the film from any line", () => {
    const { theater, state, roll } = open({ lines: PARK, pace: "watch" });
    theater.play();
    roll(6000);
    theater.finish();
    theater.jump(1);
    expect(state()).toMatchObject({ stage: "rolling", line: 1 });
  });
});

describe("one line while the film is held", () => {
  it("plays by itself and goes back to where the film was", () => {
    const { theater, screen, state, roll, words } = open({ lines: PARK, pace: "watch" });
    theater.play();
    roll(6000);
    theater.pause();
    const { t } = screen;
    const count = words.length;
    theater.playClip(0);
    expect(state()).toMatchObject({ stage: "held", clip: 0 });
    roll(5000);
    expect(state()).toMatchObject({ stage: "held", clip: null });
    expect(screen.t).toBe(t);
    expect(screen.playing).toBe(false);
    expect(words).toHaveLength(count);
  });

  it("gives way when the film goes on", () => {
    const { theater, screen, state, roll } = open({ lines: PARK, pace: "watch" });
    theater.play();
    roll(6000);
    theater.pause();
    const { t } = screen;
    theater.playClip(0);
    roll(500);
    theater.play();
    expect(state()).toMatchObject({ stage: "rolling", clip: null });
    expect(screen.t).toBe(t);
    // Not while it is already playing.
    theater.playClip(0);
    expect(state().clip).toBeNull();
  });
});

describe("one line at the very end", () => {
  it("goes back to where the film was held instead of rolling the credits", () => {
    const { theater, screen, state, roll } = open({ lines: PARK, pace: "watch" });
    theater.play();
    roll(6000);
    theater.pause();
    const { t } = screen;
    theater.playClip(4);
    roll(500);
    screen.end();
    expect(state()).toMatchObject({ stage: "held", clip: null });
    expect(screen.t).toBe(t);
    expect(screen.playing).toBe(false);
  });
});

describe("a script that arrives in pieces", () => {
  it("waits at the edge and rolls on when the next piece is there", () => {
    const { theater, state, screen, roll } = open({ lines: PARK.slice(0, 2), readyUntil: 8500, pace: "watch" });
    theater.play();
    roll(12_000);
    expect(state().stage).toBe("waiting");
    expect(screen.playing).toBe(false);
    theater.setLines(PARK, Infinity);
    expect(state().stage).toBe("rolling");
    roll(1500);
    expect(state().line).toBe(2);
  });

  it("keeps its place when an earlier piece arrives later", () => {
    const { theater, state, roll, screen } = open({ lines: PARK.slice(2), readyUntil: Infinity, pace: "watch" });
    screen.seek(8900);
    theater.play();
    roll(5000);
    const line = state().lines[state().line];
    const done = [...state().done].map((i) => state().lines[i].start);
    theater.setLines(PARK, Infinity);
    expect(state().lines[state().line]).toEqual(line);
    expect([...state().done].map((i) => state().lines[i].start)).toEqual(done);
  });
});
