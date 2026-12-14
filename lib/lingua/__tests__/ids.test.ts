import { describe, expect, it } from "vitest";
import { characterId } from "../ids";
import { CHARACTERS, SIGNS, STAGES } from "../mock";

describe("characterId", () => {
  it("matches the seed's id format", () => {
    expect(characterId("あ", "hiragana")).toBe("hira-3042");
    expect(characterId("ア", "katakana")).toBe("kata-30a2");
    expect(characterId("きゃ", "hiragana")).toBe("hira-304d-3083");
    expect(characterId("出", "kanji")).toBe("kanji-51fa");
  });

  it("is what the demo data uses everywhere", () => {
    for (const c of Object.values(CHARACTERS)) expect(c.id).toBe(characterId(c.char, c.script));
    for (const s of STAGES) for (const m of s.modules) for (const c of m.characters) expect(c).toBeDefined();
    const ids = new Set(Object.values(CHARACTERS).map((c) => c.id));
    for (const s of SIGNS) for (const w of s.words) for (const id of w.characterIds) expect(ids).toContain(id);
  });
});
