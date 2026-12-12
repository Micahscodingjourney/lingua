/**
 * Draft an easy-Japanese news article from public reports, in two steps:
 *
 * 1. `extractFacts`: Claude reads the pasted source texts and lists the
 *    facts (who, what, when, where, numbers, on-the-record quotes), each
 *    tied to the sources that report it. Facts are not copyrighted;
 *    the sources' wording is.
 * 2. `writeVersions`: Claude writes beginner, intermediate and advanced
 *    versions from the fact sheet ONLY (it never sees the source text), as
 *    word tokens with readings and meanings for furigana and glosses.
 *
 * Then `checkCopying` compares every version with every source; drafts over
 * MAX_COPIED_SHARE cannot be approved until rewritten. An admin reviews
 * every article before learners see it.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import { ARTICLE_TIERS, ARTICLE_TOPICS, articleText, copiedRuns, copiedShare, MAX_COPIED_SHARE, type ArticleTier } from "./articles";

export const DRAFTING_MODEL = "claude-opus-5-5";

export interface SourceInput {
  outlet: string;
  title: string;
  url: string;
  /** Article text pasted by the admin. Used only to extract facts and check copying; never stored. */
  text: string;
}

export const FactSheet = z.object({
  topic: z.enum(ARTICLE_TOPICS),
  summary_en: z.string().describe("One English sentence: what happened."),
  date: z.string().describe("When it happened or was announced, as written in the sources (e.g. 2026-12-12), or empty."),
  facts: z
    .array(
      z.object({
        fact: z.string().describe("One plain fact in short English. No wording copied from the sources."),
        sources: z.array(z.number().int()).describe("0-based indexes of the sources that report this fact."),
      }),
    )
    .describe("Every fact needed to tell the story, most important first. Only facts reported by at least one source."),
  disputed: z.array(z.string()).describe("Points where sources disagree or that are unconfirmed; leave these out of the article."),
});
export type FactSheet = z.infer<typeof FactSheet>;

const Token = z.object({
  text: z.string().describe("A word or particle exactly as written, or punctuation. Concatenated tokens must give the full text."),
  reading: z.string().describe("Hiragana reading for words containing kanji; empty for kana-only words, particles and punctuation."),
  meaning: z.string().describe("Short English meaning for content words; empty for particles and punctuation."),
});

const Version = z.object({
  tier: z.enum(ARTICLE_TIERS),
  title: z.string().describe("Short headline in Japanese, in your own words."),
  tokens: z.array(Token).describe("The body, split into words. Use \\n\\n inside a token's text to end a paragraph."),
});

export const Versions = z.object({ versions: z.array(Version).describe("Exactly one version per tier: beginner, intermediate, advanced.") });

export const FACTS_SYSTEM_PROMPT = `You prepare fact sheets for Lingua, an app where learners read easy Japanese news.
Read the news reports you are given and list the facts they report: who, what, when, where, numbers, and statements made on the record.
Write each fact as a short plain English sentence in your own words. Never copy phrases from the reports.
Tie each fact to the reports that state it. Put anything the reports disagree on, or that is speculation or opinion, under disputed.
Leave out names of private individuals; keep public officials, organisations and places.`;

export const WRITING_SYSTEM_PROMPT = `You write short news articles in easy Japanese for learners, from a fact sheet only.
Write three versions of the same story:
- beginner: about JLPT N5-N4. 4-6 short sentences, です/ます, one idea per sentence, mostly N5-N4 kanji, other words in kana.
- intermediate: about N3. 5-8 sentences, です/ます, common news words allowed.
- advanced: about N2-N1. 6-10 sentences, plain news style (だ/である) is fine.
Rules:
- Use only facts from the fact sheet. Do not add facts, opinions or guesses.
- Write freshly in your own words and structure. Do not use a sentence structure that a newspaper would likely use for this story.
- No headlines copied from anywhere; write your own short title.
- Split the body into word tokens. Give a hiragana reading for every token that contains kanji, and a short English meaning for every content word.
- Numbers in full-width or plain digits are fine. Keep sentences complete inside the tokens.`;

export class DraftingRefusedError extends Error {}

type Client = Pick<Anthropic, "beta">;

async function ask<T>(client: Client, schema: z.ZodType<T>, system: string, user: string, effort: "low" | "medium" | "high"): Promise<{ out: T; model: string }> {
  const message = await client.beta.messages.parse({
    model: DRAFTING_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort, format: betaZodOutputFormat(schema) },
    system,
    messages: [{ role: "user", content: user }],
  });
  if (message.stop_reason === "refusal") throw new DraftingRefusedError(message.stop_details?.explanation ?? "refused");
  if (!message.parsed_output) throw new Error(`No parsed output (stop_reason: ${message.stop_reason})`);
  return { out: message.parsed_output as T, model: message.model };
}

export function factsPrompt(sources: SourceInput[]): string {
  return sources
    .map((s, i) => `<report index="${i}" outlet="${s.outlet.replace(/"/g, "'")}">\n<title>${s.title}</title>\n${s.text}\n</report>`)
    .join("\n\n");
}

export async function extractFacts(sources: SourceInput[], client: Client = new Anthropic()) {
  return ask(client, FactSheet, FACTS_SYSTEM_PROMPT, factsPrompt(sources), "medium");
}

export async function writeVersions(facts: FactSheet, client: Client = new Anthropic()) {
  const sheet = { topic: facts.topic, summary: facts.summary_en, date: facts.date, facts: facts.facts.map((f) => f.fact) };
  return ask(client, Versions, WRITING_SYSTEM_PROMPT, `Fact sheet:\n${JSON.stringify(sheet, null, 2)}`, "high");
}

export interface CopyCheck {
  tier: ArticleTier;
  share: number;
  runs: string[];
  ok: boolean;
}

/** Compare each version (title + body) with every source text. */
export function checkCopying(versions: { tier: ArticleTier; title: string; tokens: { text: string }[] }[], sourceTexts: string[]): CopyCheck[] {
  return versions.map((v) => {
    const text = articleText(v.title, v.tokens);
    const share = Math.round(copiedShare(text, sourceTexts) * 1000) / 1000;
    const runs = [...new Set(sourceTexts.flatMap((s) => copiedRuns(text, s)))].slice(0, 10);
    return { tier: v.tier, share, runs, ok: share <= MAX_COPIED_SHARE };
  });
}

/** Tokens must rebuild text exactly; drop empty readings/meanings so the stored JSON stays small. */
export function cleanTokens(tokens: { text: string; reading?: string; meaning?: string }[]) {
  return tokens
    .filter((t) => t.text.length > 0)
    .map((t) => ({ text: t.text, ...(t.reading ? { reading: t.reading } : {}), ...(t.meaning ? { meaning: t.meaning } : {}) }));
}

/** URL-safe slug: date + short random suffix (titles are Japanese). */
export function articleSlug(date: Date = new Date(), rand: () => number = Math.random): string {
  return `${date.toISOString().slice(0, 10)}-${Math.floor(rand() * 36 ** 6).toString(36).padStart(6, "0")}`;
}
