import { Rating } from "ts-fsrs";
import { describe, expect, it } from "vitest";
import { applyAnswers, counts, dueCards, holdOf, ratingFor, schedule, type PhraseAnswer, type PhraseCard } from "../schedule";
import { when } from "../when";

const MIN = 60_000;
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 27, 9);
const answer = (at: number, over: Partial<PhraseAnswer> = {}): PhraseAnswer => ({ id: crypto.randomUUID(), phraseId: "sumimasen", skill: "hear", correct: true, helped: false, at, ...over });

/** Answer a card right each time it comes up, `n` times. */
function study(n: number, over: Partial<PhraseAnswer> = {}): PhraseCard {
  let card = schedule(undefined, answer(T0, over));
  for (let i = 1; i < n; i++) card = schedule(card, answer(card.due, over));
  return card;
}

describe("phrase schedule", () => {
  it("rates by what happened", () => {
    expect(ratingFor({ correct: false, helped: false })).toBe(Rating.Again);
    expect(ratingFor({ correct: true, helped: true })).toBe(Rating.Hard);
    expect(ratingFor({ correct: true, helped: false })).toBe(Rating.Good);
    expect(ratingFor({ correct: true, helped: false, early: true })).toBe(Rating.Easy);
    // Help cancels a quick grab.
    expect(ratingFor({ correct: true, helped: true, early: true })).toBe(Rating.Hard);
  });

  it("brings a new phrase back the same day, then spaces it out", () => {
    const first = study(1);
    expect(first.due - T0).toBeLessThanOrEqual(15 * MIN);
    const second = study(2);
    expect(second.state).toBe(2);
    expect(second.due - second.lastReview!).toBeGreaterThanOrEqual(DAY);
    const fourth = study(4);
    expect(fourth.scheduledDays).toBeGreaterThan(second.scheduledDays);
  });

  it("brings a missed phrase back within minutes", () => {
    const held = study(3);
    const missed = schedule(held, answer(held.due, { correct: false }));
    expect(missed.due - held.due).toBeLessThanOrEqual(15 * MIN);
    expect(missed.lapses).toBe(1);
  });

  it("never lets time run backward for a card", () => {
    const card = study(2);
    const late = schedule(card, answer(card.lastReview! - 5 * DAY));
    expect(late.lastReview).toBe(card.lastReview);
    expect(late.due).toBeGreaterThan(card.lastReview!);
  });

  it("only counts new and due phrases", () => {
    const card = study(2);
    expect(counts(undefined, T0)).toBe(true);
    expect(counts(card, card.due - 1)).toBe(false);
    expect(counts(card, card.due)).toBe(true);
  });

  it("applies answers in the order they happened and leaves its input alone", () => {
    const before = {};
    const a = answer(T0), b = answer(T0 + 10 * MIN);
    expect(applyAnswers(before, [b, a])).toEqual(applyAnswers(applyAnswers(before, [a]), [b]));
    expect(before).toEqual({});
  });

  it("calls a phrase kept once both skills hold for a week", () => {
    const strong = study(4), weak = study(1);
    expect(strong.scheduledDays).toBeGreaterThanOrEqual(7);
    expect(holdOf(undefined)).toBe("new");
    expect(holdOf({ hear: strong })).toBe("met");
    expect(holdOf({ hear: strong, say: weak })).toBe("met");
    expect(holdOf({ hear: strong, say: study(2) })).toBe("known");
    expect(holdOf({ hear: strong, say: strong })).toBe("kept");
  });

  it("lists due cards, longest overdue first", () => {
    const c = study(1);
    const cards = { a: { hear: { ...c, due: T0 + 5 }, say: { ...c, due: T0 - 5 } }, b: { hear: { ...c, due: T0 - 9 }, say: { ...c, due: T0 + 9 } } };
    expect(dueCards(cards, T0).map((d) => `${d.phraseId}.${d.skill}`)).toEqual(["b.hear", "a.say"]);
  });

  it("asks for the skill a phrase was never tried on, so leaving a round halfway strands nothing", () => {
    const c = { ...study(1), due: T0 + DAY };
    const due = (cards: Parameters<typeof dueCards>[0]) => dueCards(cards, T0).map((d) => `${d.phraseId}.${d.skill}`);
    expect(due({ a: { hear: c }, b: { say: c }, c: { hear: c, say: c }, d: {} })).toEqual(["a.say", "b.hear"]);
  });
});

describe("when a phrase comes back", () => {
  it("says it the way people do", () => {
    const at = (ms: number) => when(T0 + ms, T0);
    expect([at(-DAY), at(0), at(10 * MIN), at(3 * 60 * MIN), at(DAY), at(5 * DAY), at(21 * DAY), at(120 * DAY)]).toEqual(["now", "now", "in 10 minutes", "in 3 hours", "tomorrow", "in 5 days", "in 3 weeks", "in 4 months"]);
  });
});
