import { APIConnectionTimeoutError, APIError } from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import type { RawLine } from "@/lib/lingua/watch/types";
import { applyGlosses, glossPrompt, GlossError, inContext, markKnown, quick } from "../annotate";

const RAW: RawLine[] = [
  { start: 0, end: 3000, text: "昨日は公園に行った。" },
  { start: 3000, end: 5000, text: "えっと。" },
  { start: 5000, end: 9000, text: "この方がいい。" },
];

type Reply = Parameters<typeof applyGlosses>[1];
const client = (reply: Partial<{ stop_reason: string; parsed_output: Reply | null }> | Error) => {
  const parse = vi.fn(async (_: { model: string; fallbacks?: unknown; messages: { content: string }[] }) => {
    if (reply instanceof Error) throw reply;
    return { stop_reason: "end_turn", ...reply };
  });
  return { parse, client: { beta: { messages: { parse } } } as unknown as Parameters<typeof inContext>[1] };
};

describe("quick", () => {
  it("gives every line words with readings, forms and meanings", async () => {
    const [line] = await quick(RAW);
    expect(line).toEqual({
      start: 0,
      end: 3000,
      words: [
        { text: "昨日", reading: "きのう", base: "昨日", meaning: "yesterday", common: 1 },
        { text: "は" },
        { text: "公園", reading: "こうえん", base: "公園", meaning: "park", common: 2 },
        { text: "に" },
        { text: "行った", reading: "いった", base: "行く", plain: { reading: "いく", meaning: "to go" }, meaning: "went", common: 1 },
        { text: "。" },
      ],
    });
  });

  it("marks words the learner can already read", async () => {
    const [line] = markKnown(await quick(RAW), new Set(["昨", "日", "公"]));
    expect(line.words.filter((w) => w.known).map((w) => w.text)).toEqual(["昨日"]);
  });
});

describe("meanings in context", () => {
  it("lists only the words worth learning", async () => {
    expect(glossPrompt(await quick(RAW))).toBe(
      ["1. 昨日は公園に行った。", "   words: 昨日[きのう] | 公園[こうえん] | 行った[いった] = 行く", "2. えっと。", "   words: none", "3. この方がいい。", "   words: いい"].join("\n"),
    );
  });

  it("puts the answer on the right words, and drops meanings Claude left empty", async () => {
    const lines = await quick(RAW);
    const out = applyGlosses(lines, {
      lines: [
        { line: 1, english: "I went to the park yesterday.", meanings: ["yesterday", "the park", ""], readings: [] },
        { line: 3, english: "This one is better.", meanings: ["better"], readings: [{ word: "方", reading: "ホウ" }] },
      ],
    });
    expect(out[0].en).toBe("I went to the park yesterday.");
    expect(out[0].words.map((w) => w.meaning)).toEqual(["yesterday", undefined, "the park", undefined, undefined, undefined]);
    expect(out[1]).toEqual(lines[1]);
    expect(out[2].words.find((w) => w.text === "方")?.reading).toBe("ほう");
  });

  it("takes both meanings of a word that isn't in its dictionary form", async () => {
    const lines = await quick([{ start: 0, end: 3000, text: "10分かかりました。" }]);
    const word = (meaning: string) => applyGlosses(lines, { lines: [{ line: 1, english: "It took ten minutes.", meanings: [meaning], readings: [] }] })[0].words.find((w) => w.base);
    expect(word("took / to take (time)")).toMatchObject({ meaning: "took", plain: { meaning: "to take (time)" } });
    // One meaning is fine too: the word list has the other.
    expect(word("took")).toMatchObject({ meaning: "took", plain: { meaning: "to take" } });
  });

  it("keeps the quick meanings when the counts don't match", async () => {
    const lines = await quick(RAW);
    const out = applyGlosses(lines, { lines: [{ line: 1, english: "I went to the park.", meanings: ["the park"], readings: [{ word: "公園", reading: "park" }] }] });
    expect(out[0].words).toEqual(lines[0].words);
    expect(out[0].en).toBe("I went to the park.");
  });

  it("asks once for the whole stretch", async () => {
    const c = client({ parsed_output: { lines: [{ line: 1, english: "Hi", meanings: ["a", "b", "c"], readings: [] }] } });
    const out = await inContext(await quick(RAW), c.client);
    expect(c.parse).toHaveBeenCalledTimes(1);
    expect(out[0].words[0].meaning).toBe("a");
  });

  it("doesn't ask when there is nothing to explain", async () => {
    const c = client({});
    await inContext(await quick([RAW[1]]), c.client);
    expect(c.parse).not.toHaveBeenCalled();
  });

  it.each([
    ["a refusal", { stop_reason: "refusal", parsed_output: null }],
    ["a cut-off answer", { stop_reason: "max_tokens", parsed_output: null }],
    ["an answer off the schema", { stop_reason: "schema_enforcement_failed", parsed_output: null }],
    ["broken JSON", new SyntaxError("Unexpected end of JSON input")],
    ["no answer in time", new APIConnectionTimeoutError()],
  ])("gives up on %s, which may be on the bill", async (_, reply) => {
    await expect(inContext(await quick(RAW), client(reply).client)).rejects.toMatchObject({ problem: "failed", paid: true });
  });

  it.each([
    [429, "busy"],
    [529, "busy"],
    [500, "busy"],
    [401, "not-set-up"],
    [400, "failed"],
  ])("explains HTTP %i as %s, which costs nothing", async (status, problem) => {
    const failure = APIError.generate(status, { error: { message: "no" } }, undefined, new Headers());
    await expect(inContext(await quick(RAW), client(failure).client)).rejects.toMatchObject({ problem, paid: false });
  });

  it("says when there is no key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    await expect(inContext(await quick(RAW))).rejects.toMatchObject({ problem: "not-set-up", paid: false });
    await expect(inContext(await quick(RAW))).rejects.toBeInstanceOf(GlossError);
    vi.unstubAllEnvs();
  });

  it("has a meaning for the polite past of not", async () => {
    const [line] = await quick([{ start: 0, end: 3000, text: "朝ご飯を食べませんでした。" }]);
    expect(line.words.find((w) => w.base === "食べる")).toMatchObject({ text: "食べませんでした", reading: "たべませんでした", meaning: "didn't eat" });
  });
});
