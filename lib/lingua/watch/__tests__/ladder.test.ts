import { describe, expect, it } from "vitest";
import { climb, climbIn, mergeLadders, newWord, rungOf, type WordEvent } from "../ladder";
import type { Rung } from "../types";

const after = (...events: WordEvent[]) => events.reduce(climb, newWord("公園")).rung;
const from = (rung: Rung, event: WordEvent) => climb({ ...newWord("公園"), rung }, event).rung;

describe("the ladder", () => {
  it("goes English, Japanese, spoken, yours", () => {
    expect(after("english")).toBe(1);
    expect(after("english", "spot")).toBe(2);
    expect(after("english", "spot", "said")).toBe(3);
    expect(after("english", "spot", "said", "said")).toBe(4);
  });

  it("cannot be finished by watching alone", () => {
    expect(after("english", "spot", "spot", "spot", "spot")).toBe(2);
  });

  it("lets someone who already knows a word skip ahead by saying it", () => {
    expect(from(0, "said")).toBe(3);
  });

  it("gives less credit after a hint, and never takes any away", () => {
    expect(from(0, "helped")).toBe(2);
    expect(from(3, "helped")).toBe(3);
  });

  it("steps back after a miss, but one slip does not undo a word you know well", () => {
    expect(from(4, "missed")).toBe(2);
    expect(from(2, "missed")).toBe(1);
    expect(from(0, "missed")).toBe(1);
    expect(from(0, "known")).toBe(4);
  });

  it("does not hold a skipped blank against the word", () => {
    const word = { ...newWord("公園"), rung: 2 as Rung, seen: 3 };
    expect(climb(word, "skipped")).toEqual(word);
  });

  it("counts what happened", () => {
    expect(["english", "said", "missed", "helped"].reduce((s, e) => climb(s, e as WordEvent), newWord("公園"))).toMatchObject({ seen: 4, said: 2, missed: 1 });
  });

  it("leaves the old ladder alone", () => {
    const before = new Map();
    const next = climbIn(before, "公園", "english");
    expect(rungOf(next, "公園")).toBe(1);
    expect(rungOf(before, "公園")).toBe(0);
  });

  it("trusts the copy that has seen more when two devices disagree", () => {
    const merged = mergeLadders([{ ...newWord("公園"), rung: 2, seen: 4 }], [{ ...newWord("公園"), rung: 1, seen: 2 }, newWord("犬")]);
    expect(merged.get("公園")?.rung).toBe(2);
    expect(merged.size).toBe(2);
  });
});
