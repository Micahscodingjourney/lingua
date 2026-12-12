/**
 * POST /api/admin/articles/:id/approve
 *   { versions?: [{ tier, title, tokens }], sourceTexts?: string[], correction? }
 * Publishes a drafted article. Edited versions replace the drafts; because
 * source texts are not stored, send them again with any edit so the copied-
 * text check can re-run. Approval is refused while any version is over the
 * copied-text limit.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { createAdminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/server/log";
import { errorResponse, HttpError, requireAdmin } from "@/lib/server/db";
import { ARTICLE_TIERS } from "@/lib/server/articles";
import { checkCopying, cleanTokens, type CopyCheck } from "@/lib/server/article-drafting";

const Body = z.object({
  versions: z
    .array(
      z.object({
        tier: z.enum(ARTICLE_TIERS),
        title: z.string().trim().min(1).max(120),
        tokens: z.array(z.object({ text: z.string(), reading: z.string().optional(), meaning: z.string().optional() })).min(1).max(2000),
      }),
    )
    .max(3)
    .optional(),
  sourceTexts: z.array(z.string().max(20000)).max(5).optional(),
  correction: z.string().trim().max(500).optional(),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAdmin();
    const { id } = await ctx.params;
    const body = Body.parse(await req.json());
    const admin = createAdminClient();
    const { data: article, error } = await admin.from("articles").select("id, fact_sheet").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!article) throw new HttpError(404, "article_not_found");

    let check: CopyCheck[] = (article.fact_sheet?.copy_check as CopyCheck[] | undefined) ?? [];
    if (body.versions?.length) {
      if (!body.sourceTexts?.length) throw new HttpError(400, "source_texts_required_for_edits");
      const edited = body.versions.map((v) => ({ ...v, tokens: cleanTokens(v.tokens) }));
      // Re-check edited tiers; untouched tiers keep their draft-time result.
      const fresh = checkCopying(edited, body.sourceTexts);
      check = [...check.filter((c) => !fresh.some((f) => f.tier === c.tier)), ...fresh];
      for (const v of edited) {
        const { error: uErr } = await admin
          .from("article_versions")
          .upsert({ article_id: id, tier: v.tier, title: v.title, tokens: v.tokens }, { onConflict: "article_id,tier" });
        if (uErr) throw uErr;
      }
    }
    const tooClose = check.filter((c) => !c.ok);
    if (tooClose.length) {
      return NextResponse.json({ error: "too_close_to_source", copyCheck: tooClose }, { status: 409 });
    }

    const { error: aErr } = await admin
      .from("articles")
      .update({
        status: "approved",
        correction: body.correction ?? null,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        fact_sheet: { ...(article.fact_sheet ?? {}), copy_check: check },
      })
      .eq("id", id);
    if (aErr) throw aErr;
    log.info("article_approved", { article: id, edited: body.versions?.length ?? 0 });
    return NextResponse.json({ ok: true, copyCheck: check });
  } catch (e) {
    return errorResponse(e, "/api/admin/articles/[id]/approve");
  }
}
