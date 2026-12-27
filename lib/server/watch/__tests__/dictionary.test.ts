import { describe, expect, it } from "vitest";
import { toWords } from "../../japanese";
import { commonness, meaningOf } from "../dictionary";
import { inEnglish } from "../english";

/** "公園=park 行きました=went" */
const gloss = async (text: string) => {
  const words = await toWords(text);
  const meanings = await Promise.all(words.map(meaningOf));
  return words.flatMap((w, i) => (meanings[i].meaning ? [`${w.text}=${meanings[i].meaning}`] : [])).join(" ");
};

describe("meanings from the word list", () => {
  it.each([
    ["昨日は公園で犬と遊びました", "昨日=yesterday 公園=park 犬=dog 遊びました=played"],
    ["このコーヒー、美味しくない", "コーヒー=coffee 美味しくない=not delicious"],
    ["ちょっと待ってください", "ちょっと=a little 待ってください=please wait"],
    ["写真を撮りましょう", "写真=photo 撮りましょう=let's take"],
    ["猫が寝てる", "猫=cat 寝てる=sleeping"],
    ["電車が遅れている", "電車=train 遅れている=is late"],
    ["すごく寒い", "すごく=really 寒い=cold"],
    ["行きたくない", "行きたくない=don't want to go"],
  ])("%s", async (line, expected) => {
    expect(await gloss(line)).toBe(expected);
  });

  it("uses the reading to tell words with the same spelling apart", async () => {
    expect(await gloss("空が青い")).toContain("空=sky");
    expect(await gloss("この本")).toBe("本=book");
  });

  it("leaves out what it doesn't know", async () => {
    expect(await gloss("田中さんは渋谷にいる")).toBe("");
  });
});

describe("inEnglish", () => {
  it.each([
    ["to eat", { past: true }, "ate"],
    ["to stop", { past: true }, "stopped"],
    ["to carry", { past: true }, "carried"],
    ["to get on", { past: true }, "got on"],
    ["to make", { ongoing: true }, "making"],
    ["to run", { ongoing: true, past: true }, "was running"],
    ["to be surprised", { past: true }, "was surprised"],
    ["to eat", { want: true, past: true }, "wanted to eat"],
    ["to see", { ongoing: true }, "seeing"],
    ["to open", { ongoing: true }, "opening"],
    ["to eat", {}, "eat"],
  ])("%s %o", (meaning, form, expected) => {
    expect(inEnglish(meaning, "v", form)).toBe(expected);
  });
  it("handles adjectives and leaves nouns alone", () => {
    expect(inEnglish("cold", "a", { past: true })).toBe("was cold");
    expect(inEnglish("walk", "v", { past: true })).toBe("walk");
  });
});

describe("how much a word is used", () => {
  it("sorts words into the first thousand, everyday, familiar and rare", async () => {
    expect(await Promise.all(["食べる", "公園", "おにぎり", "掘削"].map(commonness))).toEqual([1, 2, 3, undefined]);
  });

  it("sees through a polite お", async () => {
    expect(await commonness("お弁当")).toBe(await commonness("弁当"));
  });
});
