import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { splitMora, stripUnspoken } from "@/lib/speech/kana";
import { DECKS } from "..";
import { beatsAt, pitchOf, takesOf } from "../recordings";

const publicDir = path.resolve(import.meta.dirname, "../../../public");
const phrases = DECKS.flatMap((d) => d.phrases);
const lines = DECKS.flatMap((d) => d.dialogue.lines);
const beats = (p: { reading: string }) => splitMora(stripUnspoken(p.reading));

describe("recordings", () => {
  it("has a woman and a man for every phrase, and one voice for every conversation line", () => {
    for (const p of phrases) expect(takesOf(p.id), p.id).toHaveLength(2);
    for (const l of lines) expect(takesOf(l.id), l.id).toHaveLength(1);
    for (const { id } of [...phrases, ...lines]) for (const t of takesOf(id)) expect(existsSync(path.join(publicDir, t.src)), t.src).toBe(true);
    expect(readdirSync(path.join(publicDir, "audio/phrases/v1")).filter((f) => f.endsWith(".mp3"))).toHaveLength(phrases.length * 2 + lines.length);
  });

  it("times every kana, in order and inside the clip", () => {
    for (const p of [...phrases, ...lines]) {
      expect(pitchOf(p.id), `${p.id} pitch`).toHaveLength(beats(p).length);
      for (const t of takesOf(p.id)) {
        expect(t.at, `${p.id} beats`).toHaveLength(beats(p).length);
        expect(t.at.every((ms, i) => ms > (t.at[i - 1] ?? -1) && ms < t.ms), `${p.id} order`).toBe(true);
      }
    }
  });

  it("draws the pitch the way it is spoken", () => {
    const line = (id: string) => pitchOf(id).map((b) => (b.high ? "H" : "L") + (b.drop ? "↓" : "")).join("");
    expect(line("sumimasen")).toBe("LHHH↓L"); // す みませ↓ん
    expect(line("douzo")).toBe("H↓LL"); // ど↓うぞ
    expect(line("konnichiwa")).toBe("LHHHH"); // never drops
    expect(line("arigatou-gozaimasu")).toBe("LH↓LLLLHHH↓L");
  });

  it("counts the beats heard so far", () => {
    const take = { at: [60, 200, 340] };
    expect([0, 60, 199, 340, 9999].map((ms) => beatsAt(take, ms))).toEqual([0, 1, 1, 3, 3]);
  });
});
