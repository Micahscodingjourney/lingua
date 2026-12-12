/**
 * POST /api/admin/articles/draft
 *   { sources: [{ outlet, title, url, text }] }   (2+ reports recommended)
 * Extracts a fact sheet with Claude, writes beginner / intermediate /
 * advanced versions from the facts only, checks each version for text
 * copied from the sources, and saves the article as `pending`.
 * Source texts are used for this request only and are not stored.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { createAdminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/server/log";
import { errorResponse, HttpError, requireAdmin } from "@/lib/server/db";
import { articleSlug, checkCopying, cleanTokens, DraftingRefusedError, extractFacts, writeVersions } from "@/lib/server/article-drafting";

export const maxDuration = 300;

const Body = z.object({
  sources: z
    .array(
      z.object({
        outlet: z.string().trim().min(1).max(100),
        title: z.string().trim().min(1).max(300),
        url: z.string().url(),
        text: z.string().trim().min(100).max(20000),
      }),
    )
    .min(1)
    .max(5),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireAdmin();
    const { sources } = Body.parse(await req.json());
    const started = Date.now();

    let facts, versions;
    try {
      facts = await extractFacts(sources);
      if (!facts.out.facts.length) throw new HttpError(422, "no_facts_found");
      versions = await writeVersions(facts.out);
    } catch (e) {
      if (e instanceof DraftingRefusedError) throw new HttpError(422, "drafting_refused");
      throw e;
    }
    const byTier = new Map(versions.out.versions.map((v) => [v.tier, { ...v, tokens: cleanTokens(v.tokens) }]));
    const drafts = [...byTier.values()];
    const check = checkCopying(drafts, sources.map((s) => s.text));

    const admin = createAdminClient();
    const { data: article, error } = await admin
      .from("articles")
      .insert({
        slug: articleSlug(),
        topic: facts.out.topic,
        status: "pending",
        sources: sources.map(({ outlet, title, url }) => ({ outlet, title, url })),
        fact_sheet: { ...facts.out, copy_check: check, models: { facts: facts.model, writing: versions.model } },
        created_by: user.id,
      })
      .select("id, slug")
      .single();
    if (error) throw error;
    const { error: vErr } = await admin
      .from("article_versions")
      .insert(drafts.map((v) => ({ article_id: article.id, tier: v.tier, title: v.title, tokens: v.tokens })));
    if (vErr) {
      await admin.from("articles").delete().eq("id", article.id);
      throw vErr;
    }
    log.info("article_drafted", { article: article.id, sources: sources.length, facts: facts.out.facts.length, ms: Date.now() - started, copied: check.map((c) => c.share) });
    return NextResponse.json({ id: article.id, slug: article.slug, facts: facts.out, versions: drafts, copyCheck: check }, { status: 201 });
  } catch (e) {
    return errorResponse(e, "/api/admin/articles/draft");
  }
}
