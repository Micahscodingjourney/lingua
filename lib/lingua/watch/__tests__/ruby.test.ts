import { describe, expect, it } from "vitest";
import { rubyParts } from "../ruby";

const show = (text: string, reading?: string) => rubyParts(text, reading).map((p) => p.text + (p.over ? `(${p.over})` : "")).join(" ");

describe("rubyParts", () => {
  it.each([
    ["公園", "こうえん", "公園(こうえん)"],
    ["食べました", "たべました", "食(た) べました"],
    ["食べ始める", "たべはじめる", "食(た) べ 始(はじ) める"],
    ["お水", "おみず", "お 水(みず)"],
    ["3本", "3ぼん", "3 本(ぼん)"],
    ["5日", "いつか", "5日(いつか)"],
    ["ビール瓶", "びーるびん", "ビール 瓶(びん)"],
  ])("%s", (text, reading, expected) => {
    expect(show(text, reading)).toBe(expected);
  });
  it("adds nothing to words without kanji, or without a reading", () => {
    expect(show("コーヒー")).toBe("コーヒー");
    expect(show("渋谷")).toBe("渋谷");
  });
});
