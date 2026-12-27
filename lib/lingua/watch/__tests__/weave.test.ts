import { describe, expect, it } from "vitest";
import { climbIn, newWord } from "../ladder";
import type { Rung, WatchLine, WatchWord } from "../types";
import { kanaOf, weave } from "../weave";

const V: Record<string, WatchWord> = {
  公園: { text: "公園", reading: "こうえん", meaning: "park", base: "公園" },
  犬: { text: "犬", reading: "いぬ", meaning: "dog", base: "犬" },
  行く: { text: "行きました", reading: "いきました", meaning: "went", base: "行く" },
  目: { text: "目", reading: "め", meaning: "eye", base: "目" },
  コーヒー: { text: "コーヒー", meaning: "coffee", base: "コーヒー" },
};
/** "公園 に 行く" → a line; words not in V are plain. Lines are 4 seconds long. */
const script = (...rows: string[]): WatchLine[] =>
  rows.map((row, i) => ({ start: i * 4000, end: i * 4000 + 3800, words: row.split(" ").map((t) => V[t] ?? { text: t }) }));
const show = (lines: WatchLine[], plans: ReturnType<typeof weave>) =>
  plans.map((p, i) => lines[i].words.flatMap((w, k) => (p.treatments[k] === "plain" ? [] : [`${w.base}:${p.treatments[k]}`])).join(" "));
const ladder = (rungs: Record<string, Rung>) => new Map(Object.entries(rungs).map(([base, rung]) => [base, { ...newWord(base), rung }]));

describe("weave", () => {
  it("walks one word from English to Japanese to the learner's own voice", () => {
    const lines = script("公園 です", "公園 は 広い", "公園 に います", "公園 が 好き");
    expect(show(lines, weave(lines, new Map(), { pace: "join" }))).toEqual(["公園:english", "公園:spot", "公園:say", ""]);
  });

  it("never does more than one thing in a line", () => {
    const lines = script("公園 で 犬 と コーヒー", "犬 と 公園 に 行く", "コーヒー を 公園 で", "犬 と 行く", "公園 の 犬", "コーヒー と 犬");
    for (const pace of ["watch", "join", "speak"] as const)
      for (const p of weave(lines, new Map(), { pace })) expect(p.treatments.filter((t) => t === "say" || t === "english").length).toBeLessThanOrEqual(1);
  });

  it("never stops the video when the learner only wants to watch", () => {
    const lines = script(...Array.from({ length: 30 }, (_, i) => (i % 2 ? "公園 で 犬" : "コーヒー を")));
    expect(weave(lines, new Map(), { pace: "watch" }).some((p) => p.treatments.includes("say"))).toBe(false);
  });

  it("asks more often at the speaking pace", () => {
    const lines = script(...Array.from({ length: 30 }, (_, i) => (i % 2 ? "公園 で 犬" : "コーヒー を 行く")));
    const asked = (pace: "join" | "speak") => weave(lines, new Map(), { pace }).filter((p) => p.treatments.includes("say")).length;
    expect(asked("speak")).toBeGreaterThan(asked("join"));
    // About one blank every 15 seconds at the default pace: 2 minutes of video here.
    expect(asked("join")).toBeGreaterThanOrEqual(6);
    expect(asked("join")).toBeLessThanOrEqual(9);
  });

  it("prefers a word that is part-way up over a new one", () => {
    const lines = script("です", "です", "です", "犬 と 公園");
    const plans = weave(lines, ladder({ 犬: 2 }), { pace: "join" });
    expect(lines[3].words[plans[3].focus!].base).toBe("犬");
    expect(plans[3].support).toBe("meaning");
  });

  it("gives away less as a word gets stronger", () => {
    const lines = script("です", "です", "です", "犬 です");
    const support = (rung: Rung) => weave(lines, ladder({ 犬: rung }), { pace: "speak" })[3].support;
    expect([1, 2, 3, 4].map((r) => support(r as Rung))).toEqual(["meaning", "meaning", "none", "none"]);
  });

  it("does not ask for sounds too short to hear, or for words it cannot read", () => {
    const lines = script("です", "です", "目 です");
    lines[2].words.push({ text: "東京都", meaning: "Tokyo", base: "東京都" });
    expect(weave(lines, new Map(), { pace: "speak" })[2].treatments).not.toContain("say");
  });

  it("treats words from phrase cards as met: marked in Japanese, and first to be asked", () => {
    const lines = script("公園 で 犬 と コーヒー", "犬 と 公園", "コーヒー と 公園");
    const plans = weave(lines, new Map(), { pace: "speak", studying: new Set(["コーヒー"]) });
    expect(show(lines, plans)).toEqual(["公園:english コーヒー:spot", "公園:say", "コーヒー:say"]);
    expect(plans[2].support).toBe("meaning");
  });

  it("teaches words people use all the time before rare ones", () => {
    const rare: WatchWord = { text: "掘削", reading: "くっさく", meaning: "digging", base: "掘削" };
    const lines = script("です 公園");
    lines[0].words = [rare, { text: "と" }, { ...V.犬, common: 1 }];
    expect(show(lines, weave(lines, new Map(), { pace: "join" }))).toEqual(["犬:english"]);
    // Unless the film keeps coming back to it.
    const later = Array.from({ length: 3 }, (_, i) => ({ start: 4000 * (i + 1), end: 4000 * (i + 1) + 3000, words: [rare] }));
    expect(show(lines, weave([...lines, ...later], new Map(), { pace: "join" }).slice(0, 1))).toEqual(["掘削:english"]);
  });

  it("puts no English on everyday words when the learner knows those", () => {
    const lines = script("です", "です", "です");
    for (const l of lines) l.words = [{ ...V.犬, common: 1 }, { text: "と" }, { ...V.コーヒー, common: 2 }];
    const taped = (knows: 0 | 1 | 2) => weave(lines, new Map(), { pace: "watch", knows }).flatMap((p, i) => (p.focus === null ? [] : [lines[i].words[p.focus].base]));
    expect(taped(0)[0]).toBe("犬");
    expect(taped(1)).toEqual(["コーヒー"]);
    expect(taped(2)).toEqual([]);
    // What happened here counts more than the level: a word they missed gets its help back.
    expect(show(lines, weave(lines, ladder({ 犬: 1 }), { pace: "watch", knows: 2 }))[0]).toBe("犬:spot");
  });

  it("keeps earlier lines as they were when planning again after a miss", () => {
    const lines = script("公園 です", "公園 は 広い", "公園 に います", "公園 が 好き", "公園 へ", "公園 も");
    const first = weave(lines, new Map(), { pace: "join" });
    const again = weave(lines, ladder({ 公園: 1 }), { pace: "join", from: 3, previous: first });
    expect(again.slice(0, 3)).toEqual(first.slice(0, 3));
    expect(show(lines, again)[3]).toBe("公園:spot");
  });

  it("does not put off the next blank when it is re-planned after every line", () => {
    const lines = script(...Array.from({ length: 12 }, (_, i) => (i % 2 ? "公園 で 犬" : "コーヒー を 行く")));
    let plans = weave(lines, new Map(), { pace: "join" });
    const whole = show(lines, plans);
    for (let from = 1; from < lines.length; from++) {
      const before = plans.slice(0, from);
      let known = new Map();
      before.forEach((p, i) =>
        p.treatments.forEach((t, k) => {
          const base = lines[i].words[k].base;
          if (base && t !== "plain") known = new Map(climbIn(known, base, t === "say" ? "said" : t));
        }),
      );
      plans = weave(lines, known, { pace: "join", from, previous: before });
    }
    expect(show(lines, plans)).toEqual(whole);
  });

  it("gives the same mix every time", () => {
    const lines = script("公園 で 犬", "犬 と 行く", "コーヒー を");
    expect(weave(lines, new Map(), { pace: "join" })).toEqual(weave(lines, new Map(), { pace: "join" }));
  });

  it("copes with an empty script", () => {
    expect(weave([], new Map(), { pace: "join" })).toEqual([]);
  });
});

describe("kanaOf", () => {
  it("reads words written in kana as they are", () => {
    expect(kanaOf(V.コーヒー)).toBe("コーヒー");
    expect(kanaOf(V.公園)).toBe("こうえん");
    expect(kanaOf({ text: "東京" })).toBeNull();
  });
});
