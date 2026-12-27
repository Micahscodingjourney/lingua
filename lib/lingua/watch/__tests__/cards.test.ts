import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WatchLine } from "../types";

/** 昨日は公園に行った。 "I went to the park yesterday." */
const line: WatchLine = {
  start: 61_000,
  end: 63_500,
  en: "I went to the park yesterday.",
  words: [
    { text: "昨日", reading: "きのう", base: "昨日", meaning: "yesterday" },
    { text: "は" },
    { text: "公園", reading: "こうえん", base: "公園", meaning: "the park" },
    { text: "に" },
    { text: "行った", reading: "いった", base: "行く", plain: { reading: "いく", meaning: "to go" }, meaning: "went" },
    { text: "。" },
  ],
};
const film = { id: "abcdefghijk", title: "公園の朝", nudge: 0 };

describe("films and phrase cards", () => {
  let cards: typeof import("../cards");
  let progress: typeof import("@/lib/phrases/progress");

  beforeEach(async () => {
    vi.resetModules();
    const disk = new Map<string, string>();
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", { cookie: "lingua-learner=aaaa1111", addEventListener: () => {} });
    vi.stubGlobal("localStorage", { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v) });
    vi.useFakeTimers();
    cards = await import("../cards");
    progress = await import("@/lib/phrases/progress");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("puts the dictionary form on the card, with the line it came from", () => {
    expect(cards.cardFor(line.words[4], line, film)).toEqual({
      text: "行く",
      reading: "いく",
      meaning: "to go",
      example: "昨日は公園に行った。",
      exampleMeaning: "I went to the park yesterday.",
      source: { kind: "video", videoId: "abcdefghijk", startMs: 61_000, endMs: 63_500, title: "公園の朝" },
    });
    expect(cards.cardFor(line.words[2], line, film)).toMatchObject({ text: "公園", reading: "こうえん", meaning: "the park" });
  });

  it("points at the moment as the learner timed it, and copes without a title", () => {
    const early = { ...line, start: 200 };
    expect(cards.cardFor(line.words[2], early, { ...film, title: "", nudge: -750 })?.source).toMatchObject({ startMs: 0, endMs: 62_750, title: "a YouTube video" });
  });

  it("makes no card for small words or words without a meaning", () => {
    expect(cards.cardFor(line.words[1], line, film)).toBeNull();
    expect(cards.cardFor({ text: "渋谷", reading: "しぶや", base: "渋谷" }, line, film)).toBeNull();
  });

  it("needs no reading when the dictionary form is plain kana", () => {
    expect(cards.cardFor({ text: "すごく", base: "すごい", plain: { meaning: "amazing" }, meaning: "really" }, line, film)).toMatchObject({ text: "すごい", reading: "すごい", meaning: "amazing" });
  });

  it("knows which words have a card, and which can still be put back", () => {
    const state = () => ({ saved: progress.savedPhrases(), cards: Object.fromEntries(progress.knownPhrases().map((k) => [k.id, {}])) });
    const now = () => cards.holding("行く", state());
    expect(now()).toBe("none");
    progress.saveCard(cards.cardFor(line.words[4], line, film)!);
    expect(now()).toBe("fresh");
    progress.recordAnswer({ phraseId: "mine:行く", skill: "hear", correct: true, helped: false });
    expect(now()).toBe("held");
    // The decks teach this one already.
    expect(cards.holding("すみません", state())).toBe("held");
  });

  it("counts kept words and the words of practiced phrases as studied", () => {
    expect(cards.studiedWords().size).toBe(0);
    progress.saveCard(cards.cardFor(line.words[2], line, film)!);
    progress.recordAnswer({ phraseId: "daijoubu-desu", skill: "hear", correct: true, helped: false });
    const words = cards.studiedWords();
    expect(words.has("公園")).toBe(true);
    expect(words.has("大丈夫")).toBe(true);
    expect(words.has("です")).toBe(false);
  });
});
