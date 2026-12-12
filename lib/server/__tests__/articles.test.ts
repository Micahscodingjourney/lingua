import { describe, expect, it } from "vitest";
import { articleText, copiedRuns, copiedShare, coverage, MAX_COPIED_SHARE } from "../articles";

describe("coverage", () => {
  it("weights by occurrence and counts unknown glyphs against", () => {
    const counts = { "kanji-51fa": 1, "kanji-53e3": 2, "hira-3067": 1, "hira-3059": 1 };
    expect(coverage(counts, 0, new Set(["kanji-51fa", "kanji-53e3"]))).toBe(0.6);
    expect(coverage(counts, 5, new Set(["kanji-51fa", "kanji-53e3", "hira-3067", "hira-3059"]))).toBe(0.5);
    expect(coverage({}, 0, new Set())).toBe(1);
  });
});

describe("copied text check", () => {
  const source = "東京都は１２日、来年４月から都内の全ての公立小学校で給食を無償化すると発表した。";

  it("finds a reused phrase and ignores punctuation and spacing", () => {
    const draft = "東京都は、来年４月から都内の全ての公立小学校で、給食をただにします。";
    const runs = copiedRuns(draft, source);
    expect(runs[0]).toBe("来年4月から都内の全ての公立小学校で給食を");
    expect(copiedShare(draft, [source])).toBeGreaterThan(MAX_COPIED_SHARE);
  });

  it("passes a fresh rewrite that only shares names and short words", () => {
    const fresh = "東京都の小学校では、来年の春から、昼ごはんのお金がいらなくなります。";
    expect(copiedRuns(fresh, source)).toEqual([]);
    expect(copiedShare(fresh, [source])).toBe(0);
  });

  it("joins title and tokens like the database does", () => {
    expect(articleText("出口", [{ text: "は" }, { text: "こちら", reading: "こちら" }])).toBe("出口はこちら");
  });
});
