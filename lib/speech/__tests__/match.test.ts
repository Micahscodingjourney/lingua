import { describe, expect, it } from "vitest";
import { splitMora, toMorae } from "../kana";
import { matchSpoken, type SpokenTarget } from "../match";

const water: SpokenTarget = {
  text: "お水をください",
  reading: "おみずをください",
  words: [{ text: "お" }, { text: "水", reading: "みず" }, { text: "を" }, { text: "ください" }],
};
const missed = (r: { units: { kana: string; hit: boolean }[] }) => r.units.filter((u) => !u.hit).map((u) => u.kana);

describe("splitMora", () => {
  it("keeps small kana with the beat before, and っ ん ー on their own", () => {
    expect(splitMora("きょうはちょっと")).toEqual(["きょ", "う", "は", "ちょ", "っ", "と"]);
    expect(splitMora("コーヒーファン")).toEqual(["コ", "ー", "ヒ", "ー", "ファ", "ン"]);
  });
});

describe("toMorae", () => {
  it("folds spellings that sound the same but keeps the written kana", () => {
    expect(toMorae("とうきょう").map((m) => m.sound)).toEqual(["と", "お", "きょ", "お"]);
    expect(toMorae("コーヒー").map((m) => m.sound)).toEqual(["こ", "お", "ひ", "い"]);
    expect(toMorae("せんせい").map((m) => m.kana)).toEqual(["せ", "ん", "せ", "い"]);
  });
});

describe("matchSpoken", () => {
  it("passes the phrase however the recogniser spells it", () => {
    for (const heard of ["お水をください", "お水を下さい", "おみずをください。", "オミズヲクダサイ"]) {
      const r = matchSpoken(water, [heard]);
      expect(r, heard).toMatchObject({ verdict: "match", score: 1 });
      expect(missed(r)).toEqual([]);
    }
  });

  it("finds the phrase inside a longer sentence", () => {
    expect(matchSpoken(water, ["すみませんお水をくださいませんか"])).toMatchObject({ verdict: "match" });
    expect(matchSpoken({ text: "雨", reading: "あめ" }, ["今日は雨が降っています"])).toMatchObject({ verdict: "match" });
  });

  it("checks every alternative, not just the first", () => {
    const r = matchSpoken({ text: "雨", reading: "あめ" }, ["飴", "雨"]);
    expect(r).toMatchObject({ verdict: "match", heard: "雨" });
  });

  it("accepts a homophone once it has a dictionary reading, and says when it needs one", () => {
    const rain = { text: "雨", reading: "あめ" };
    expect(matchSpoken(rain, ["飴"])).toMatchObject({ verdict: "miss", unread: true });
    expect(matchSpoken(rain, ["飴"], ["あめ"])).toMatchObject({ verdict: "match", unread: false });
  });

  it("shows which beats were missing", () => {
    const r = matchSpoken(water, ["お水ください"]);
    expect(r.verdict).toBe("match");
    expect(missed(r)).toEqual(["を"]);
  });

  it("calls a half-right try close and a different phrase a miss", () => {
    expect(matchSpoken({ text: "いただきます", reading: "いただきます" }, ["いただけます"])).toMatchObject({ verdict: "close" });
    expect(matchSpoken(water, ["おやすみなさい"]).verdict).toBe("miss");
    expect(matchSpoken({ text: "ありがとう", reading: "ありがとう" }, ["おはよう"]).verdict).toBe("miss");
  });

  it("forgives long vowels and voicing a little, because recognisers do too", () => {
    expect(matchSpoken({ text: "ありがとう", reading: "ありがとう" }, ["ありがと"]).verdict).toBe("match");
    expect(matchSpoken({ text: "またね", reading: "またね" }, ["まだね"]).verdict).toBe("close");
  });

  it("counts an accepted wording as a full match", () => {
    const sorry: SpokenTarget = { text: "すみません", reading: "すみません", accept: ["すいません"] };
    expect(matchSpoken(sorry, ["あ、すいません"])).toMatchObject({ verdict: "match", score: 1 });
  });

  it("reads a lone 事 as こと but leaves 仕事 alone", () => {
    const t: SpokenTarget = { text: "そんなことないよ", reading: "そんなことないよ" };
    expect(matchSpoken(t, ["そんな事ないよ"])).toMatchObject({ verdict: "match", score: 1 });
    expect(matchSpoken(t, ["仕事ないよ"]).unread).toBe(true);
  });

  it("works on half-finished interim text", () => {
    const r = matchSpoken(water, ["お水"]);
    expect(r.units.map((u) => u.hit)).toEqual([true, true, true, false, false, false, false, false]);
  });

  it("handles silence and empty targets", () => {
    expect(matchSpoken(water, [])).toMatchObject({ verdict: "miss", score: 0, heard: "" });
    expect(matchSpoken(water, ["。"]).score).toBe(0);
    expect(matchSpoken({ text: "", reading: "" }, ["あ"])).toMatchObject({ verdict: "miss", units: [] });
  });
});
