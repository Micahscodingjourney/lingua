import { describe, expect, it } from "vitest";
import { fitOf } from "../fit";
import { newWord } from "../ladder";
import type { WatchLine, WatchWord } from "../types";

const word = (base: string, common?: 1 | 2 | 3): WatchWord => ({ text: base, base, meaning: "x", ...(common ? { common } : {}) });
/** Two-second lines of two four-beat words and one beat of grammar: 9 beats, 4.5 a second. */
const film = (n: number, ...words: WatchWord[]): WatchLine[] =>
  Array.from({ length: n }, (_, i) => ({ start: i * 5000, end: i * 5000 + 2000, words: [words[(2 * i) % words.length], { text: "は" }, words[(2 * i + 1) % words.length]] }));

describe("how hard a film is", () => {
  it("counts everyday words and how fast people talk, leaving pauses out", () => {
    const fit = fitOf(film(8, word("ともだち", 1), word("おにごっ", 3)), new Map(), {})!;
    expect(fit.everyday).toBe(0.5);
    expect(fit.known).toBe(0);
    expect(fit.speed).toBeCloseTo(4.5);
  });

  it("knows what this learner knows: said here, or below their level, but not what is only on their cards", () => {
    const lines = film(8, word("ともだち", 1), word("おにごっ"), word("こうえん", 2), word("さんぽう"));
    const ladder = new Map([["おにごっ", { ...newWord("おにごっ"), rung: 3 as const }]]);
    expect(fitOf(lines, ladder, {})!.known).toBe(0.25);
    expect(fitOf(lines, ladder, { knows: 1 })!.known).toBe(0.5);
    expect(fitOf(lines, ladder, { knows: 2, studying: new Set(["さんぽう"]) })!.known).toBe(0.75);
  });

  it("says nothing about a film it has hardly heard", () => {
    expect(fitOf(film(3, word("ともだち", 1), word("こうえん", 1)), new Map(), {})).toBeNull();
    expect(fitOf([], new Map(), {})).toBeNull();
  });
});
