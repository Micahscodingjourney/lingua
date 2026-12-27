import { describe, expect, it } from "vitest";
import { toKana, toWords } from "../japanese";

/** 公園[こうえん] で 犬[いぬ] と 遊びました[あそびました] */
const show = async (text: string) => (await toWords(text)).map((w) => w.text + (w.reading ? `[${w.reading}]` : "")).join(" ");
const bases = async (text: string) => (await toWords(text)).flatMap((w) => (w.base ? [w.base] : []));
const form = async (text: string) => (await toWords(text)).find((w) => w.form)?.form;

describe("toWords", () => {
  it.each([
    ["昨日は公園で犬と遊びました。", "昨日[きのう] は 公園[こうえん] で 犬[いぬ] と 遊びました[あそびました] 。"],
    ["毎朝散歩しています", "毎朝[まいあさ] 散歩しています[さんぽしています]"],
    ["一人で行かなければならなかったんです", "一人[ひとり] で 行かなければならなかった[いかなければならなかった] ん です"],
    ["お水を二本ください", "お水[おみず] を 二本[にほん] ください"],
    ["きれいな人ですね", "きれいな 人[ひと] です ね"],
    ["楽しそうに走っていた", "楽しそうに[たのしそうに] 走っていた[はしっていた]"],
    ["ちょっと待ってください", "ちょっと 待ってください[まってください]"],
    ["早く起きられなかった", "早く[はやく] 起きられなかった[おきられなかった]"],
    ["日本人の友達", "日本人[にほんじん] の 友達[ともだち]"],
    ["本当にありがとうございました", "本当に[ほんとうに] ありがとうございました"],
    ["何も食べませんでした。", "何[なに] も 食べませんでした[たべませんでした] 。"],
    ["元気ではありませんでした", "元気[げんき] で は ありませんでした"],
    ["昨日食べるんでした", "昨日[きのう] 食べる[たべる] んでした"],
  ])("keeps whole words together: %s", async (text, expected) => {
    expect(await show(text)).toBe(expected);
  });

  it("always gives back the text it was given", async () => {
    for (const text of ["えっと、 Lingua で　勉強してる😀！", "「どういう意味？」って聞いた…", "ＡＢＣ123ガガガ", "鬱陶しい齟齬", ""]) expect((await toWords(text)).map((w) => w.text).join("")).toBe(text);
  });

  it("gives the dictionary form of words worth learning, and only those", async () => {
    expect(await bases("昨日は友達と公園で犬と遊びました")).toEqual(["昨日", "友達", "公園", "犬", "遊ぶ"]);
    expect(await bases("田中さんは渋谷に3時に着いた")).toEqual(["着く"]);
    expect(await bases("えっと、あの、まあ、これはペンです")).toEqual(["これ", "ペン"]);
    expect(await bases("そういうことがあると思う")).toEqual(["思う"]);
  });

  it("files 散歩する under 散歩, so the noun and the verb are one word", async () => {
    expect(await bases("散歩しました")).toEqual(["散歩"]);
  });

  it.each([
    ["行った", "行く[いく]"],
    ["来ました", "来る[くる]"],
    ["買って来た", "買う[かう]"],
    ["お水を飲みたい", "飲む[のむ]"],
    ["美味しくなかった", "美味しい[おいしい]"],
    ["間に合わなかった", "間に合う[まにあう]"],
    ["散歩してきた", "散歩[さんぽ]"],
    ["特別な日", "特別[とくべつ]"],
    ["わかりました", ""],
    ["公園です", ""],
  ])("knows how the dictionary form sounds when it isn't the one on screen: %s", async (text, expected) => {
    expect((await toWords(text)).flatMap((w) => (w.baseReading ? [`${w.base}[${w.baseReading}]`] : [])).join(" ")).toBe(expected);
  });

  it("notes what the endings mean", async () => {
    expect(await form("食べました")).toEqual({ past: true });
    expect(await form("行きたくない")).toEqual({ want: true, negative: true });
    expect(await form("寝てる")).toEqual({ ongoing: true });
    expect(await form("写真を撮りましょう")).toEqual({ lets: true });
    expect(await form("見てください")).toEqual({ please: true });
    expect(await form("美味しくなかった")).toEqual({ negative: true, past: true });
    expect(await form("回したら")).toBeUndefined();
    expect(await form("行きませんでした")).toEqual({ negative: true, past: true });
    expect(await form("わからん")).toEqual({ negative: true });
    expect(await form("食べるんでした")).toBeUndefined();
  });

  it("reads counters the way people say them", async () => {
    expect(await show("3本と10分と4月5日と20歳")).toBe("3本[3ぼん] と 10分[10ぷん] と 4月[4がつ] 5日[いつか] と 20歳[20さい]");
    expect(await show("二人で三百円")).toBe("二人[ふたり] で 三百円[さんびゃくえん]");
  });
});

describe("toKana", () => {
  it("turns what a recogniser wrote into sounds", async () => {
    expect(await toKana("公園に行きました")).toBe("こうえんにいきました");
    expect(await toKana("飴")).toBe("あめ");
    expect(await toKana("コーヒー")).toBe("こーひー");
  });
});
