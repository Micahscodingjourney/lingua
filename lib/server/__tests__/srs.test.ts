import { describe, expect, it } from "vitest";
import { Rating, State } from "ts-fsrs";
import { cardToRow, gradeReview, isSkillLearned, learnedSet, newReviewRow, orderReviewQueue, ratingForRead, ratingForWrite, rowToCard, type ReviewRow } from "../srs";

const day = 86_400_000;

describe("ratings", () => {
  it("maps trace grades to FSRS ratings", () => {
    expect(ratingForWrite("clean")).toBe(Rating.Good);
    expect(ratingForWrite("clean", 1)).toBe(Rating.Hard);
    expect(ratingForWrite("pass")).toBe(Rating.Hard);
    expect(ratingForWrite("repeat")).toBe(Rating.Again);
    expect(ratingForRead(false, 100)).toBe(Rating.Again);
    expect(ratingForRead(true, 1500, true)).toBe(Rating.Easy);
    expect(ratingForRead(true, 1500)).toBe(Rating.Good); // pick-one caps at Good
    expect(ratingForRead(true, 3000, true)).toBe(Rating.Good);
    expect(ratingForRead(true, undefined, true)).toBe(Rating.Good);
    expect(ratingForRead(true, 8000)).toBe(Rating.Good);
  });
});

describe("scheduling", () => {
  it("write and read cards schedule independently", () => {
    const t0 = new Date("2026-12-12T09:00:00Z");
    let w = newReviewRow("u", "hira-3042", "write", t0);
    let r = newReviewRow("u", "hira-3042", "read", t0);
    w = gradeReview(w, Rating.Again, t0);
    r = gradeReview(r, Rating.Easy, t0);
    expect(new Date(r.due).getTime()).toBeGreaterThan(new Date(w.due).getTime());
    expect(w.skill).toBe("write");
    expect(r.skill).toBe("read");
  });

  it("reaches Learned after several good reviews", () => {
    let t = new Date("2026-12-12T09:00:00Z");
    let row: ReviewRow = newReviewRow("u", "hira-3042", "write", t);
    for (let i = 0; i < 8 && !isSkillLearned(row); i++) {
      row = gradeReview(row, Rating.Good, t);
      t = new Date(row.due);
    }
    expect(row.state).toBe(State.Review);
    expect(isSkillLearned(row)).toBe(true);
  });

  it("needs both skills for a learned character", () => {
    const learnedRow = { state: State.Review, scheduled_days: 10 };
    const set = learnedSet([
      { character_id: "hira-3042", skill: "write", ...learnedRow },
      { character_id: "hira-3042", skill: "read", ...learnedRow },
      { character_id: "hira-3044", skill: "write", ...learnedRow },
      { character_id: "hira-3044", skill: "read", state: State.Review, scheduled_days: 3 },
    ]);
    expect([...set]).toEqual(["hira-3042"]);
  });
});

describe("review queue", () => {
  it("alternates skills and avoids the same character back to back", () => {
    const base = Date.parse("2026-12-12T00:00:00Z");
    const due = ["hira-3042", "hira-3044", "hira-3046"].flatMap((c, i) => [
      { character_id: c, skill: "write" as const, due: new Date(base + i * day).toISOString() },
      { character_id: c, skill: "read" as const, due: new Date(base + i * day + 1).toISOString() },
    ]);
    const q = orderReviewQueue(due);
    expect(q).toHaveLength(6);
    for (let i = 1; i < q.length; i++) {
      expect(q[i].character_id).not.toBe(q[i - 1].character_id);
    }
    expect(q.filter((x, i) => i > 0 && x.skill === q[i - 1].skill).length).toBeLessThanOrEqual(1);
  });
});

describe("edge cases", () => {
  const learnRow = (skill: "write" | "read") => {
    let t = new Date("2026-12-12T09:00:00Z");
    let row: ReviewRow = newReviewRow("u", "hira-3042", skill, t);
    for (let i = 0; i < 10 && !isSkillLearned(row); i++) {
      row = gradeReview(row, Rating.Good, t);
      t = new Date(row.due);
    }
    return { row, t };
  };

  it("a lapse drops a character out of the learned set", () => {
    const w = learnRow("write");
    const r = learnRow("read");
    expect(learnedSet([w.row, r.row]).has("hira-3042")).toBe(true);
    const lapsed = gradeReview(w.row, Rating.Again, w.t);
    expect(learnedSet([lapsed, r.row]).has("hira-3042")).toBe(false);
  });

  it("round-trips rows through cards, including a null last_review", () => {
    const fresh = newReviewRow("u", "hira-3042", "read", new Date("2026-12-12T09:00:00Z"));
    expect(fresh.last_review).toBeNull();
    expect(cardToRow(rowToCard(fresh), fresh)).toEqual(fresh);
    const graded = gradeReview(fresh, Rating.Good, new Date("2026-12-12T09:00:00Z"));
    expect(cardToRow(rowToCard(graded), graded)).toEqual(graded);
  });

  it("orders mixed timestamp formats by time, not by string", () => {
    const q = orderReviewQueue([
      { character_id: "a", skill: "write" as const, due: "2026-12-12T10:00:00.000Z" },
      { character_id: "b", skill: "write" as const, due: "2026-12-12T18:30:00+09:00" }, // 09:30Z, earlier
    ]);
    expect(q.map((x) => x.character_id)).toEqual(["b", "a"]);
  });

  it("respects the limit and handles a single character", () => {
    const due = Array.from({ length: 10 }, (_, i) => ({ character_id: `c${i}`, skill: (i % 2 ? "read" : "write") as "read" | "write", due: `2026-12-12T0${i}:00:00Z` }));
    expect(orderReviewQueue(due, 3)).toHaveLength(3);
    const one = orderReviewQueue([
      { character_id: "x", skill: "write" as const, due: "2026-12-12T00:00:00Z" },
      { character_id: "x", skill: "read" as const, due: "2026-12-12T00:00:01Z" },
    ]);
    expect(one.map((r) => r.skill)).toEqual(["write", "read"]);
  });

  it("is deterministic for a fixed card and time, fuzz included", () => {
    const now = new Date("2026-12-12T09:00:00Z");
    const run = () => {
      let row = newReviewRow("u", "hira-3042", "write", now);
      let t = now;
      for (let i = 0; i < 5; i++) {
        row = gradeReview(row, Rating.Good, t);
        t = new Date(row.due);
      }
      return row.due;
    };
    expect(run()).toBe(run());
  });
});
