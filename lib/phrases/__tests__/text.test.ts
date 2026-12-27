import { describe, expect, it } from "vitest";
import { splitMora, stripUnspoken } from "@/lib/speech/kana";
import { allPhrases, DECKS, getPhrase } from "..";
import { furigana } from "../furigana";
import { romajiBeats, romajiWords } from "../romaji";

describe("furigana", () => {
  it("puts kana over the kanji only", () => {
    expect(furigana("話せます", "はなせます")).toEqual([{ text: "話", over: "はな" }, { text: "せます" }]);
    expect(furigana("お茶", "おちゃ")).toEqual([{ text: "お" }, { text: "茶", over: "ちゃ" }]);
    expect(furigana("生きがい", "いきがい")).toEqual([{ text: "生", over: "い" }, { text: "きがい" }]);
    expect(furigana("すみません")).toEqual([{ text: "すみません" }]);
    expect(furigana("ドキドキ", "どきどき")).toEqual([{ text: "ドキドキ" }]);
  });

  it("adds back up to the reading for every word in the decks", () => {
    for (const w of DECKS.flatMap((d) => [...d.phrases, ...d.dialogue.lines]).flatMap((p) => p.words)) {
      const parts = furigana(w.text, w.reading);
      expect(parts.map((r) => r.text).join("")).toBe(w.text);
      if (w.reading) expect(parts.map((r) => r.over ?? r.text).join(""), w.text).toBe(w.reading);
    }
  });
});

describe("romaji", () => {
  it("spells each beat the Hepburn way", () => {
    expect(romajiBeats("すみません").join("")).toBe("sumimasen");
    expect(romajiBeats("ちょっと").join("")).toBe("chotto");
    expect(romajiBeats("しゅみ").join("")).toBe("shumi");
    expect(romajiBeats("コーヒー")).toEqual(["ko", "o", "hi", "i"]);
    expect(romajiBeats("まっちゃ").join("")).toBe("matcha");
    expect(romajiBeats("パーティー").join("")).toBe("paatii");
  });

  it("reads は as wa when it's a particle", () => {
    const spell = (id: string) => romajiWords(getPhrase(id)!.words).map((w) => w.join("")).join(" ").trim();
    expect(spell("konnichiwa")).toBe("konnichiwa");
    expect(spell("dezaato-wa-betsubara")).toBe("dezaato wa betsubara");
    expect(spell("ohayou-gozaimasu")).toContain("ohayou");
    for (const p of allPhrases()) expect(romajiWords(p.words).flat()).toHaveLength(splitMora(stripUnspoken(p.reading)).length);
  });

  it("has a spelling for every beat in the decks", () => {
    for (const p of allPhrases()) for (const kana of p.reading.split(/[^ぁ-ゖァ-ヺー]+/).filter(Boolean)) expect(romajiBeats(kana).every(Boolean), p.reading).toBe(true);
  });
});
