import { describe, expect, it } from "vitest";
import type { PhraseAnswer } from "@/lib/phrases/schedule";
import { cardToPhraseRow, gradeAnswers, rowsToCards, SyncBody } from "../phrases";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 27, 9);
const answer = (over: Partial<PhraseAnswer> = {}): PhraseAnswer => ({ id: crypto.randomUUID(), phraseId: "sumimasen", skill: "say", correct: true, helped: false, at: NOW, ...over });

describe("grading synced answers", () => {
  it("pays for a new or due phrase, not for drilling it", () => {
    const { xp, log, rows } = gradeAnswers({}, [answer({ at: NOW - 3000 }), answer({ at: NOW - 2000 }), answer({ at: NOW - 1000 })], NOW);
    expect(log.map((l) => l.xp_awarded)).toEqual([5, 0, 0]);
    expect(xp).toBe(5);
    expect(rows).toHaveLength(1); // one card, however many answers
    expect(rows[0].reps).toBe(3);
  });

  it("pays nothing for a wrong answer", () => {
    expect(gradeAnswers({}, [answer({ correct: false })], NOW).xp).toBe(0);
  });

  it("pulls answer times into a believable range", () => {
    const { log } = gradeAnswers({}, [answer({ at: NOW + 9 * DAY }), answer({ phraseId: "douzo", at: 1 })], NOW);
    expect(log.map((l) => Date.parse(l.answered_at)).sort((a, b) => a - b)).toEqual([NOW - 60 * DAY, NOW]);
  });

  it("reads back the cards it writes", () => {
    const { cards, rows } = gradeAnswers({}, [answer(), answer({ skill: "hear" })], NOW);
    expect(rowsToCards(rows)).toEqual(cards);
    expect(cardToPhraseRow("sumimasen", "say", cards.sumimasen.say!)).toEqual(rows[0]);
  });
});

describe("sync request", () => {
  it("fills in what's missing and refuses what's malformed", () => {
    expect(SyncBody.parse({})).toEqual({ answers: [], saves: [], removes: [] });
    expect(SyncBody.safeParse({ answers: [{ ...answer(), id: "not-a-uuid" }] }).success).toBe(false);
    expect(SyncBody.safeParse({ answers: [{ ...answer(), skill: "write" }] }).success).toBe(false);
    expect(SyncBody.safeParse({ saves: [{ text: "あ".repeat(121), reading: "あ", meaning: "a", addedAt: NOW }] }).success).toBe(false);
  });

  it("ignores anything that looks like a rating", () => {
    const [a] = SyncBody.parse({ answers: [{ ...answer(), rating: 4, xp: 999 }] }).answers;
    expect(a).not.toHaveProperty("rating");
    expect(a).not.toHaveProperty("xp");
  });
});
