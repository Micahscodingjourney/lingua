/**
 * GET /api/articles/:id?tier=beginner|intermediate|advanced
 * One approved article version, as reader tokens: furigana only on words
 * with a kanji the learner hasn't learned, `known` on words they can read.
 * Without `tier`, picks like the feed (hardest readable, else easiest).
 */
import { NextResponse } from "next/server";
import { errorResponse, getLearnedSet, HttpError, requireUser } from "@/lib/server/db";
import { ARTICLE_TIERS, coverage, READABLE_COVERAGE, toReaderTokens, type ArticleTier, type ArticleToken } from "@/lib/server/articles";
import { linkCharacters } from "@/lib/server/tagging";

interface VersionRow {
  tier: ArticleTier;
  title: string;
  tokens: ArticleToken[];
  char_counts: Record<string, number>;
  unknown_glyphs: number;
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await ctx.params;
    const want = new URL(req.url).searchParams.get("tier");
    if (want && !(ARTICLE_TIERS as readonly string[]).includes(want)) throw new HttpError(400, "invalid_tier");

    // RLS returns approved articles only (and fact_sheet is not granted).
    const [{ data: article, error }, { data: versions, error: vErr }, learned, { data: chars, error: cErr }] = await Promise.all([
      supabase.from("articles").select("id, slug, topic, published_on, sources, correction").eq("id", id).maybeSingle(),
      supabase.from("article_versions").select("tier, title, tokens, char_counts, unknown_glyphs").eq("article_id", id),
      getLearnedSet(supabase, user.id),
      supabase.from("characters").select("id, glyph"),
    ]);
    if (error || vErr || cErr) throw error ?? vErr ?? cErr;
    if (!article || !versions?.length) throw new HttpError(404, "article_not_found");

    const rank = (t: ArticleTier) => ARTICLE_TIERS.indexOf(t);
    const scored = (versions as VersionRow[])
      .map((v) => ({ ...v, coverage: coverage(v.char_counts, v.unknown_glyphs, learned) }))
      .sort((a, b) => rank(a.tier) - rank(b.tier));
    const readable = scored.filter((v) => v.coverage >= READABLE_COVERAGE);
    const pick = want ? scored.find((v) => v.tier === want) : (readable[readable.length - 1] ?? scored[0]);
    if (!pick) throw new HttpError(404, "tier_not_found");

    const glyphToId = new Map((chars ?? []).map((c: { id: string; glyph: string }) => [c.glyph, c.id]));
    return NextResponse.json({
      id: article.id,
      slug: article.slug,
      topic: article.topic,
      publishedOn: article.published_on,
      sources: article.sources,
      correction: article.correction,
      tier: pick.tier,
      tiers: scored.map((v) => ({ tier: v.tier, coverage: v.coverage })),
      coverage: pick.coverage,
      assisted: pick.coverage < READABLE_COVERAGE,
      title: toReaderTokens([{ text: pick.title }], learned, (t) => linkCharacters(t, glyphToId))[0],
      tokens: toReaderTokens(pick.tokens, learned, (t) => linkCharacters(t, glyphToId)),
    });
  } catch (e) {
    return errorResponse(e, "/api/articles/[id]");
  }
}
