import { describe, expect, it } from "vitest";
import { Rating, State } from "ts-fsrs";
import { gradeReview, isSkillLearned, learnedSet, newReviewRow, orderReviewQueue, ratingForRead, ratingForWrite, type ReviewRow } from "../srs";

const day = 86_400_000;

describe("ratings", () => {
  it("maps trace grades to FSRS ratings", () => {
    expect(ratingForWrite("clean")).toBe(Rating.Good);
    expect(ratingForWrite("clean", 1)).toBe(Rating.Hard);
    expect(ratingForWrite("pass")).toBe(Rating.Hard);
    expect(ratingForWrite("repeat")).toBe(Rating.Again);
    expect(ratingForRead(false, 100)).toBe(Rating.Again);
    expect(ratingForRead(true, 1500)).toBe(Rating.Easy);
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
