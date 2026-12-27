import { describe, expect, it } from "vitest";
import { cleanCaption, clockToMs, japaneseShare, parseTranscript, shapeLines } from "../transcript";

const lines = (input: string) => {
  const r = parseTranscript(input);
  if (!r.ok) throw new Error(r.problem);
  return r.lines;
};
const texts = (input: string) => lines(input).map((l) => l.text);

describe("YouTube's transcript panel", () => {
  it("reads times on their own rows", () => {
    const got = lines("0:00\n[音楽]\n0:05\nこんにちは、皆さん。\n0:09\n今日は公園に行きます。\n1:02:03\nさようなら、また明日。");
    expect(got).toEqual([
      { start: 5000, end: 9000, text: "こんにちは、皆さん。" },
      { start: 9000, end: 21_000, text: "今日は公園に行きます。" },
      { start: 3_723_000, end: 3_727_000, text: "さようなら、また明日。" },
    ]);
  });

  it("drops the hidden labels that come along when copied", () => {
    expect(texts("0:05\n5 seconds\nこんにちは、皆さん。\n1:09\n1 minute, 9 seconds\n今日は公園に行きます。\n1:15\n1 分 15 秒\nとても楽しいですね。")).toEqual([
      "こんにちは、皆さん。",
      "今日は公園に行きます。",
      "とても楽しいですね。",
    ]);
  });

  it("reads times on the same row as the text", () => {
    expect(lines("0:05 こんにちは、皆さん。\n0:09 今日は公園に行きます。")[1]).toMatchObject({ start: 9000, text: "今日は公園に行きます。" });
  });

  it("does not mistake a time inside speech for a timestamp", () => {
    expect(texts("0:05\n10:30に集まってください。\n0:09\nはい、わかりました。")).toEqual(["10:30に集まってください。", "はい、わかりました。"]);
  });

  it("leaves out chapter headings and the language picker", () => {
    expect(texts("Chapter 1: Morning\n0:05\nおはようございます。\nMorning walk\n0:09\n散歩に行きましょう。\nJapanese (auto-generated)")).toEqual([
      "おはようございます。",
      "散歩に行きましょう。",
    ]);
  });

  it("makes one line of two that start in the same second", () => {
    const got = lines("0:05\nこんにちは、皆さん。\n0:05\n今日は公園に行きます。\n0:09\nいい天気ですね。");
    expect(got).toEqual([
      { start: 5000, end: 9000, text: "こんにちは、皆さん。\u3000今日は公園に行きます。" },
      { start: 9000, end: 13_000, text: "いい天気ですね。" },
    ]);
    expect(lines("0:05\n今日は公園に\n0:05\n行きたいと思います\n0:09\nいい天気ですね")[0].text).toBe("今日は公園に行きたいと思います");
  });

  it("joins the crumbs auto-captions leave behind", () => {
    const got = lines("0:01\nえっと\n0:02\n今日は公園に\n0:04\n行きたいと思います\n0:08\nいい天気ですね");
    expect(got[0]).toEqual({ start: 1000, end: 4000, text: "えっと今日は公園に" });
    expect(got).toHaveLength(3);
  });
});

describe("subtitle files", () => {
  it("reads .srt with Windows line ends and a byte order mark", () => {
    const r = parseTranscript("\uFEFF1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>おはようございます。</i>\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,250\r\n（田中）いい天気ですね。\r\n");
    expect(r).toEqual({
      ok: true,
      format: "srt",
      lines: [
        { start: 1500, end: 3000, text: "おはようございます。" },
        { start: 4000, end: 6250, text: "いい天気ですね。" },
      ],
    });
  });

  it("copes with .srt files that lost their blank lines", () => {
    expect(texts("1\n00:00:01,500 --> 00:00:03,000\nおはようございます。\n2\n00:00:04,000 --> 00:00:06,250\nいい天気ですね。")).toEqual(["おはようございます。", "いい天気ですね。"]);
  });

  it("keeps each line once when captions roll up the screen", () => {
    const vtt = [
      "WEBVTT",
      "Kind: captions",
      "Language: ja",
      "",
      "00:00:00.160 --> 00:00:02.389 align:start position:0%",
      " ",
      "こんにちは<00:00:00.960><c>皆さん</c>",
      "",
      "00:00:02.389 --> 00:00:02.399 align:start position:0%",
      "こんにちは皆さん",
      " ",
      "",
      "00:00:02.399 --> 00:00:05.030 align:start position:0%",
      "こんにちは皆さん",
      "今日は<00:00:02.960><c>公園に</c><00:00:03.439><c>来ました</c>",
      "",
      "00:00:05.030 --> 00:00:05.040 align:start position:0%",
      "今日は公園に来ました",
      " ",
    ].join("\n");
    const r = parseTranscript(vtt);
    expect(r).toMatchObject({ ok: true, format: "vtt" });
    expect(texts(vtt)).toEqual(["こんにちは皆さん", "今日は公園に来ました"]);
    expect(lines(vtt)[1].start).toBe(2399);
  });
});

describe("what goes wrong", () => {
  it("says so when nothing was pasted", () => {
    expect(parseTranscript("  \n ")).toEqual({ ok: false, problem: "empty" });
  });
  it("needs times", () => {
    expect(parseTranscript("こんにちは。今日は公園に行きます。")).toEqual({ ok: false, problem: "no-times" });
  });
  it("notices an English transcript", () => {
    expect(parseTranscript("0:01\nHello everyone\n0:04\nToday we go to the park")).toEqual({ ok: false, problem: "not-japanese" });
  });
  it("notices a Chinese transcript, which is all kanji and no kana", () => {
    expect(parseTranscript("0:01\n大家好\n0:04\n今天我們去公園")).toEqual({ ok: false, problem: "not-japanese" });
  });
  it("refuses something far too long", () => {
    expect(parseTranscript("あ".repeat(400_001))).toEqual({ ok: false, problem: "too-long" });
  });
});

describe("shaping lines", () => {
  it("splits a long line at sentence ends and shares out its time", () => {
    const got = shapeLines([{ start: 0, end: 10_000, text: "昨日は友達と一緒に公園へ行きました。とても天気がよくて、たくさん写真を撮りました。" }]);
    expect(got.map((l) => l.text)).toEqual(["昨日は友達と一緒に公園へ行きました。", "とても天気がよくて、たくさん写真を撮りました。"]);
    expect(got[0].end).toBe(got[1].start);
    expect(got[1].end).toBe(10_000);
  });

  it("cuts speech that runs on without a pause, where a word starts if it can", () => {
    const talk = "それで昨日は友達と一緒に駅前の新しい店に行ってみたんですけどすごく混んでいて全然入れなくて仕方なく近くの公園で一時間くらい待ってからもう一度行ってみたらやっと入れたので本当に嬉しかったです";
    const got = shapeLines([{ start: 0, end: 20_000, text: talk }]);
    expect(got.map((l) => l.text).join("")).toBe(talk);
    expect(got.map((l) => l.text.slice(0, 2))).toEqual(["それ", "全然", "一時"]);
    expect(got.at(-1)!.end).toBe(20_000);
  });

  it("never makes a line the server would refuse", () => {
    const got = shapeLines([
      { start: 0, end: 60_000, text: "あ".repeat(1000) },
      { start: 60_000, end: null, text: "𠮷".repeat(200) },
      { start: 70_000, end: null, text: "thank you so much for watching this one and see you in the next video ".repeat(5) },
    ]);
    for (const l of got) expect(l.text.length).toBeLessThanOrEqual(51);
    // No half characters, and no English word cut in two.
    expect(got.map((l) => l.text).join("")).not.toMatch(/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
    const words = got.filter((l) => l.start >= 70_000).flatMap((l) => l.text.trim().split(/\s+/));
    expect(new Set(words)).toEqual(new Set("thank you so much for watching this one and see you in the next video".split(" ")));
  });

  it("gives a paragraph the time it takes to say it", () => {
    const paragraph = "今日は公園に行きました。犬と遊びました。".repeat(8);
    expect(shapeLines([{ start: 0, end: 45_000, text: paragraph }]).at(-1)!.end).toBe(45_000);
    // One short line still leaves the screen.
    expect(shapeLines([{ start: 0, end: 45_000, text: "はい、わかりました。" }])[0].end).toBe(12_000);
  });

  it("starts every line at a moment of its own", () => {
    const got = shapeLines([
      { start: 1000, end: 1001, text: "一番目の文です。二番目の文です。三番目の文です。四番目の文です。五番目の文です。" },
      { start: 1002, end: 5000, text: "次の文です。" },
    ]);
    expect(got.length).toBeGreaterThan(2);
    got.slice(1).forEach((l, i) => expect(l.start).toBeGreaterThan(got[i].start));
  });

  it("says a line once when a file has it twice", () => {
    expect(shapeLines([{ start: 0, end: 2000, text: "はい。" }, { start: 0, end: 3000, text: "はい。" }])).toEqual([{ start: 0, end: 3000, text: "はい。" }]);
  });

  it("orders lines and never lets one run into the next", () => {
    const got = shapeLines([
      { start: 5000, end: 9000, text: "二番目の文です。" },
      { start: 1000, end: 7000, text: "一番目の文です。" },
    ]);
    expect(got).toEqual([
      { start: 1000, end: 5000, text: "一番目の文です。" },
      { start: 5000, end: 9000, text: "二番目の文です。" },
    ]);
  });
});

describe("cleaning", () => {
  it("keeps only what is spoken", () => {
    expect(cleanCaption("♪ [音楽] さくら ♪")).toBe("さくら");
    expect(cleanCaption(">> そうですね&nbsp;&amp; はい")).toBe("そうですね & はい".replace(/ /g, "\u3000"));
    expect(cleanCaption("ﾊﾛｰ（笑）")).toBe("ハロー");
    expect(cleanCaption("I love you だよ")).toBe("I love you\u3000だよ");
  });
  it("measures Japanese", () => {
    expect(japaneseShare("こんにちは world")).toBe(0.5);
    expect(japaneseShare("今天我們去公園")).toBe(0);
  });
  it("reads clocks", () => {
    expect(clockToMs("1:05")).toBe(65_000);
    expect(clockToMs("00:01:05,5")).toBe(65_500);
  });
});
