import { describe, expect, it } from "vitest";
import { hasKanji, stripUnspoken, toHiragana } from "@/lib/speech/kana";
import { matchSpoken } from "@/lib/speech/match";
import { allPhrases, DECKS, getPhrase, needsReading, STAGES } from "..";

const KANA = /^[ぁ-ゖァ-ヺー、。？！]+$/;
const sound = (s: string) => toHiragana(stripUnspoken(s));

describe("phrase decks", () => {
  it("has twelve decks of twelve, ordered from everyday to rare", () => {
    expect(DECKS.map((d) => d.phrases.length)).toEqual(new Array(12).fill(12));
    const order = STAGES.map((s) => s.id);
    const stages = DECKS.map((d) => order.indexOf(d.stage));
    expect(stages).toEqual([...stages].sort((a, b) => a - b));
  });

  it("never reuses an id, a phrase or a meaning", () => {
    const ps = allPhrases();
    expect(ps).toHaveLength(144);
    for (const key of ["id", "text", "meaning"] as const) {
      const seen = ps.map((p) => p[key]);
      expect(seen.filter((v, i) => seen.indexOf(v) !== i), key).toEqual([]);
    }
    expect(new Set(DECKS.map((d) => d.glyph)).size).toBe(12);
  });

  it.each(DECKS.map((d) => [d.id, d] as const))("%s: every phrase is complete", (_id, deck) => {
    for (const p of deck.phrases) {
      expect(p.id, p.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(p.reading, `${p.id} reading`).toMatch(KANA);
      expect(p.scene.split("{}"), `${p.id} scene has one gap`).toHaveLength(2);
      // The scene must not give the answer away.
      expect(p.scene.toLowerCase(), `${p.id} scene`).not.toContain(p.meaning.toLowerCase());
      expect(new Set([p.meaning, ...p.guesses]).size, `${p.id} guesses`).toBe(3);
      if (p.literal) expect(p.literal.toLowerCase(), `${p.id} literal`).not.toBe(p.meaning.toLowerCase());
      for (const w of p.words) {
        if (needsReading(w)) expect(w.reading, `${p.id} ${w.text}`).toMatch(KANA);
        else expect(w.reading, `${p.id} ${w.text} doesn't need a reading`).toBeUndefined();
      }
      for (const a of p.accept)
        expect(matchSpoken({ ...p, accept: [] }, [a]).verdict, `${p.id}: ${a} is understood without listing it`).not.toBe("match");
    }
  });

  it.each(DECKS.map((d) => [d.id, d] as const))("%s: the conversation uses the deck's phrases", (_id, deck) => {
    const { lines } = deck.dialogue;
    const mine = lines.filter((l) => l.who === "you");
    expect(mine.length).toBeGreaterThanOrEqual(4);
    for (const l of mine) {
      expect(getPhrase(l.phraseId ?? "")?.deckId, `${l.id} phrase`).toBe(deck.id);
    }
    // At least three of the lines you say contain the phrase itself, not a cousin of it.
    const used = mine.filter((l) => {
      const core = sound(getPhrase(l.phraseId!)!.text).replace(/だね$|だよ$|です$/, "");
      return sound(l.text).includes(core);
    });
    expect(used.length, "lines that use the phrase itself").toBeGreaterThanOrEqual(3);
    for (const l of lines) {
      expect(l.reading, `${l.id} reading`).toMatch(KANA);
      for (const w of l.words) if (needsReading(w)) expect(w.reading, `${l.id} ${w.text}`).toMatch(KANA);
    }
  });

  it("accepts its own spelling and kana when spoken, and rejects the rest of the deck", () => {
    for (const deck of DECKS)
      for (const p of deck.phrases) {
        for (const said of [p.text, p.reading, ...p.accept]) expect(matchSpoken(p, [said]).verdict, `${p.id}: ${said}`).toBe("match");
        for (const other of deck.phrases)
          if (other !== p) expect(matchSpoken(p, [other.text]).verdict, `${p.id} vs ${other.id}`).not.toBe("match");
      }
  });

  it("keeps the English plain: no long dashes, no straight quotes around speech", () => {
    for (const p of allPhrases())
      for (const s of [p.meaning, p.literal, p.scene, p.note, ...p.guesses]) {
        expect(s ?? "", p.id).not.toMatch(/—|"/);
        expect(hasKanji(p.meaning), p.id).toBe(false);
      }
  });
});
