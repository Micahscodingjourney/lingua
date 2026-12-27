import { describe, expect, it } from "vitest";
import { allPhrases, DECKS, getDeck, getPhrase } from "..";
import { echoIn } from "../echoes";
import { confusable, toPhrase, type SavedPhrase } from "../mine";
import { asGuess, dealKaruta, decidingBeat, guessesFor, nextPhrases, shuffle, tilesFor, tooAlike } from "../rounds";
import { applyAnswers } from "../schedule";

/** A repeatable stand-in for Math.random. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const deck = getDeck("first-words")!;
const meet = (ids: string[]) => applyAnswers({}, ids.map((phraseId, i) => ({ id: `${i}`, phraseId, skill: "hear" as const, correct: true, helped: false, at: i })));

describe("rounds", () => {
  it("teaches a deck four at a time, in order", () => {
    const first = nextPhrases(deck.phrases, {});
    expect(first.map((p) => p.id)).toEqual(deck.phrases.slice(0, 4).map((p) => p.id));
    expect(nextPhrases(deck.phrases, meet(first.map((p) => p.id)))[0].id).toBe(deck.phrases[4].id);
    expect(nextPhrases(deck.phrases, meet(deck.phrases.map((p) => p.id)))).toEqual([]);
  });

  it("deals rows of three with every called card on the field", () => {
    for (const size of [6, 9] as const)
      for (const n of [1, 3, 4, 5, 9, 12]) {
        const field = dealKaruta(allPhrases().slice(0, n), allPhrases(), { size }, dice(n));
        expect(field.cards).toHaveLength(n > 4 ? size : 6);
        expect(new Set(field.cards.map((c) => c.id)).size).toBe(field.cards.length);
        expect(field.read).toHaveLength(Math.min(n, size - 2));
        expect(field.read.every((p) => field.cards.includes(p))).toBe(true);
      }
  });

  it("never lays a stray card beside one that means nearly the same", () => {
    expect(tooAlike({ meaning: "Thank you" }, { meaning: "Thank you so much" })).toBe(true);
    expect(tooAlike({ meaning: "Good morning" }, { meaning: "I'm hungry" })).toBe(false);
    for (const d of DECKS) {
      const field = dealKaruta(d.phrases.slice(0, 4), allPhrases(), {}, dice(d.step));
      const strays = field.cards.filter((c) => !field.read.includes(c));
      for (const s of strays) for (const c of field.cards) if (c !== s) expect(tooAlike(s, c), `${s.meaning} / ${c.meaning}`).toBe(false);
    }
  });

  it("lays out cards that start like the ones it reads", () => {
    const read = [getPhrase("sumimasen")!];
    for (let seed = 1; seed < 9; seed++) {
      const { cards } = dealKaruta(read, allPhrases(), {}, dice(seed));
      expect(cards.filter((c) => c.reading.startsWith("す")).length, cards.map((c) => c.text).join(" ")).toBeGreaterThan(1);
    }
  });

  it("reads a few phrases that aren't on the mat, when given some", () => {
    const known = allPhrases().slice(0, 30);
    for (const [size, extra] of [[6, 1], [9, 2]] as const) {
      const field = dealKaruta(known.slice(0, 7), known, { size, absent: known }, dice(size));
      const absent = field.read.filter((p) => !field.cards.includes(p));
      expect(absent).toHaveLength(extra);
      for (const p of absent) for (const c of field.cards) expect(tooAlike(p, c)).toBe(false);
    }
  });

  it("finds the beat that tells a card from the rest of the mat", () => {
    const cats = allPhrases().filter((p) => p.reading.startsWith("ねこ"));
    expect(cats).toHaveLength(3);
    // ねこの, ねこじ, ねこに: the third beat decides.
    for (const p of cats) expect(decidingBeat(p, cats)).toBe(3);
    expect(decidingBeat(cats[0], [cats[0], getPhrase("sumimasen")!])).toBe(1);
    const short = { ...cats[0], id: "x", reading: "ねこ" };
    expect(decidingBeat(short, cats)).toBe(2);
  });

  it("offers tiles that rebuild the phrase, plus a few that don't belong", () => {
    for (const p of allPhrases()) {
      const { answer, table } = tilesFor(p, deck.phrases, dice(3));
      expect(answer.length, p.text).toBeGreaterThan(1);
      const left = [...table];
      for (const t of answer) left.splice(left.indexOf(t), 1);
      expect(left.length, p.text).toBeGreaterThanOrEqual(2);
      expect(left.some((t) => answer.includes(t)), p.text).toBe(false);
    }
    expect(tilesFor(getPhrase("sumimasen")!, [], dice(1)).answer).toEqual(["す", "み", "ま", "せ", "ん"]);
  });

  describe("guesses for a word saved from a film", () => {
    const save = (text: string, meaning: string): SavedPhrase => ({ text, reading: text, meaning, addedAt: 0 });
    /** The wrong answers as the learner sees them, over many rounds. */
    const wrong = (word: SavedPhrase, saved: SavedPhrase[] = [word]) =>
      Array.from({ length: 20 }, (_, seed) => {
        const phrase = toPhrase(word);
        const choices = guessesFor(phrase, confusable(phrase, saved), dice(seed + 1));
        expect(choices).toContain(phrase.meaning);
        expect(new Set(choices.map(asGuess)).size).toBe(3);
        return choices.filter((c) => c !== phrase.meaning).map(asGuess);
      }).flat();

    it("are all built alike, so the right one doesn't stand out", () => {
      for (const c of wrong(save("公園", "the park"))) expect(c).toMatch(/^[A-Z][a-z]+$/);
      for (const c of wrong(save("投げる", "to throw"))) expect(c).toMatch(/^To [a-z]+$/);
      for (const c of wrong(save("お腹が空く", "to get hungry"))) expect(c).toMatch(/^To [a-z]+( up)?$/);
      for (const c of wrong(save("なるべく早く", "as soon as possible"))) expect(c.split(" ").length).toBeGreaterThan(2);
    });

    it("come from the learner's other cards first", () => {
      const film = [save("公園", "the park"), save("犬", "dog"), save("空", "the sky"), save("投げる", "to throw")];
      expect(new Set(wrong(film[0], film))).toEqual(new Set(["Dog", "Sky"]));
    });

    it("never say the same thing twice", () => {
      const film = [save("する", "to do"), save("やる", "to do"), save("少し", "a little"), save("ちょっと", "a little; a bit")];
      expect(wrong(film[0], film)).not.toContain("To do");
      expect(wrong(film[2], film)).not.toContain("A little; a bit");
    });

    it("start with a capital letter, like the decks", () => {
      expect([save("投げる", "to throw"), save("アイフォン", "iPhone")].map((s) => toPhrase(s).meaning)).toEqual(["To throw", "iPhone"]);
    });

    it("lose an article that would point at them, unless they need it", () => {
      expect(["The park", "The other day", "A little", "To throw", "Theater"].map(asGuess)).toEqual(["Park", "The other day", "A little", "To throw", "Theater"]);
    });
  });

  it("shuffles without losing anything", () => {
    expect(shuffle([1, 2, 3, 4], dice(9)).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe("echoes", () => {
  it("links a word to the phrase it was met in", () => {
    const met = new Set(["neko-no-te"]);
    const nekojita = allPhrases().find((p) => p.text.startsWith("猫舌"))!;
    const neko = allPhrases().find((p) => p.text.startsWith("猫の手"))!;
    met.add(neko.id);
    expect(echoIn(nekojita, (id) => met.has(id))).toEqual({ word: "猫舌", from: neko });
    expect(echoIn(nekojita, () => false)).toBeNull();
  });

  it("finds a fair number of links, and none through filler words", () => {
    const seen = new Set<string>();
    const links = allPhrases().flatMap((p) => {
      const e = echoIn(p, (id) => seen.has(id));
      seen.add(p.id);
      return e ? [e.word] : [];
    });
    expect(links.length).toBeGreaterThan(20);
    expect(links).not.toContain("します");
    expect(links.some((w) => w.startsWith("一"))).toBe(false);
  });
});
