import { describe, expect, it } from "vitest";
import { articleSlug, checkCopying, cleanTokens, extractFacts, factsPrompt, writeVersions, DraftingRefusedError, type FactSheet } from "../article-drafting";

const source = { outlet: "Example News", title: "Free school lunches", url: "https://example.com/a", text: "東京都は１２日、来年４月から都内の全ての公立小学校で給食を無償化すると発表した。" };

/** A fake Anthropic client that records what it was asked. */
function fakeClient(outputs: unknown[]) {
  const calls: { system: string; user: string }[] = [];
  const client = {
    beta: {
      messages: {
        parse: async (req: { system: string; messages: { content: string }[] }) => {
          calls.push({ system: req.system, user: req.messages[0].content });
          return { stop_reason: "end_turn", model: "claude-opus-5-5", parsed_output: outputs.shift() };
        },
      },
    },
  };
  return { client: client as never, calls };
}

const facts: FactSheet = {
  topic: "society",
  summary_en: "Tokyo will make public elementary school lunches free from next April.",
  date: "2026-12-12",
  facts: [{ fact: "Tokyo announced free lunches at all public elementary schools from April.", sources: [0] }],
  disputed: [],
};

describe("drafting pipeline", () => {
  it("gives the writer the fact sheet only, never the source text", async () => {
    const { client, calls } = fakeClient([facts, { versions: [] }]);
    const f = await extractFacts([source], client);
    await writeVersions(f.out, client);
    expect(calls[0].user).toContain("給食を無償化"); // fact extraction reads the report
    expect(calls[1].user).not.toContain("無償化"); // writing sees only English facts
    expect(calls[1].user).toContain("free lunches");
  });

  it("raises refusals", async () => {
    const client = { beta: { messages: { parse: async () => ({ stop_reason: "refusal", stop_details: { explanation: "no" }, model: "m", parsed_output: null }) } } };
    await expect(extractFacts([source], client as never)).rejects.toBeInstanceOf(DraftingRefusedError);
  });

  it("labels each report with its index for fact citations", () => {
    expect(factsPrompt([source, { ...source, outlet: 'A "B"' }])).toContain(`<report index="1" outlet="A 'B'">`);
  });
});

describe("copy check", () => {
  it("blocks a version that reuses the report's wording and passes a fresh one", () => {
    const check = checkCopying(
      [
        { tier: "advanced", title: "給食無償化", tokens: [{ text: "東京都は来年４月から都内の全ての公立小学校で給食を無償化する。" }] },
        { tier: "beginner", title: "きゅうしょくが ただに", tokens: [{ text: "東京の小学校では、春から昼ごはんのお金がいりません。" }] },
      ],
      [source.text],
    );
    expect(check[0]).toMatchObject({ tier: "advanced", ok: false });
    expect(check[0].runs[0]).toContain("都内の全ての公立小学校で給食を");
    expect(check[1]).toMatchObject({ tier: "beginner", ok: true, share: 0, runs: [] });
  });
});

describe("helpers", () => {
  it("drops empty readings, meanings and tokens", () => {
    expect(cleanTokens([{ text: "東京", reading: "とうきょう", meaning: "Tokyo" }, { text: "は", reading: "", meaning: "" }, { text: "" }])).toEqual([
      { text: "東京", reading: "とうきょう", meaning: "Tokyo" },
      { text: "は" },
    ]);
  });

  it("makes date-prefixed slugs", () => {
    expect(articleSlug(new Date("2026-12-12T10:00:00Z"), () => 0.5)).toMatch(/^2026-12-12-[0-9a-z]{6}$/);
  });
});
