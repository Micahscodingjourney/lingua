/**
 * POST /api/admin/signs/:id/approve
 * Saves the admin-corrected tags: inserts each new word (a DB trigger links
 * it to its characters and flags unknown glyphs; existing words are left
 * untouched), replaces the sign's items, stores
 * license and author, and marks the sign approved. Refuses with 409 when a
 * face or plate is flagged or a word has glyphs Lingua doesn't teach, unless
 * `force` is set (forced words still never reach the feed).
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { createAdminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/server/log";
import { errorResponse, HttpError, requireAdmin } from "@/lib/server/db";
import { SIGN_CATEGORIES } from "@/lib/server/tagging";

const Body = z.object({
  category: z.enum(SIGN_CATEGORIES),
  location: z.string().max(200).optional(),
  license: z.string().min(1),
  license_url: z.string().url().optional(),
  source_url: z.string().url().optional(),
  author: z.string().min(1),
  contains_faces_or_plates: z.boolean(),
  force: z.boolean().default(false),
  items: z
    .array(
      z.object({
        text: z.string().min(1).max(40),
        reading: z.string().min(1).max(80),
        meaning: z.string().min(1).max(120),
        bbox: z.object({ x: z.number().int().min(0), y: z.number().int().min(0), w: z.number().int().min(1), h: z.number().int().min(1) }),
        question_type: z.enum(["meaning", "reading", "find", "write"]),
        prompt: z.string().max(200).optional(),
        /** Wrong options for meaning questions; the right meaning is added here. */
        distractors: z.array(z.string().min(1)).max(5).default([]),
        /** Wrong options for reading questions, in kana; the right reading is added here. */
        reading_distractors: z.array(z.string().min(1)).max(5).default([]),
      }),
    )
    .min(1),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAdmin();
    const { id: signId } = await ctx.params;
    const body = Body.parse(await req.json());
    if (body.contains_faces_or_plates && !body.force) throw new HttpError(409, "blur_faces_or_plates_first");

    const admin = createAdminClient();
    const { data: sign } = await admin.from("signs").select("id, width, height").eq("id", signId).single();
    if (!sign) throw new HttpError(404, "sign_not_found");
    const outOfBounds = body.items.filter((i) => i.bbox.x + i.bbox.w > sign.width || i.bbox.y + i.bbox.h > sign.height);
    if (outOfBounds.length) throw new HttpError(400, "bbox_out_of_bounds");

    // Insert new words only; never overwrite a seeded JMdict word's meaning or source.
    const { error: insErr } = await admin
      .from("words")
      .upsert(body.items.map((i) => ({ text: i.text, reading: i.reading, meaning: i.meaning, source: "sign" })), { onConflict: "text,reading", ignoreDuplicates: true });
    if (insErr) throw insErr;
    const { data: words, error: wordsErr } = await admin
      .from("words")
      .select("id, text, reading, has_unknown_glyphs")
      .in("text", [...new Set(body.items.map((i) => i.text))]);
    if (wordsErr) throw wordsErr;
    const byKey = new Map((words ?? []).map((w) => [`${w.text}|${w.reading}`, w]));
    const notFound = body.items.filter((i) => !byKey.has(`${i.text}|${i.reading}`));
    if (notFound.length) throw new HttpError(500, "word_insert_failed");

    const unknown = body.items.filter((i) => byKey.get(`${i.text}|${i.reading}`)!.has_unknown_glyphs).map((i) => i.text);
    if (unknown.length && !body.force) {
      return NextResponse.json({ error: "unknown_characters", words: unknown }, { status: 409 });
    }

    const itemRows = body.items.map((it) => ({
      sign_id: signId,
      word_id: byKey.get(`${it.text}|${it.reading}`)!.id,
      bbox_x: it.bbox.x,
      bbox_y: it.bbox.y,
      bbox_w: it.bbox.w,
      bbox_h: it.bbox.h,
      question_type: it.question_type,
      prompt: it.prompt ?? null,
      // Pick-the-answer for both meaning and reading: beginners often have no Japanese keyboard.
      choices:
        it.question_type === "meaning" ? [it.meaning, ...it.distractors]
        : it.question_type === "reading" ? [it.reading, ...it.reading_distractors]
        : [],
      answer: it.question_type === "reading" ? it.reading : it.question_type === "meaning" ? it.meaning : it.text,
    }));

    // TODO(signs): replace these three writes with the DB workstream's
    // approve_sign() RPC so a failed insert can't leave a half-tagged sign.
    const { error: delErr } = await admin.from("sign_items").delete().eq("sign_id", signId);
    if (delErr) throw delErr;
    const { error: itemsErr } = await admin.from("sign_items").insert(itemRows);
    if (itemsErr) throw itemsErr;
    const { error: signErr } = await admin
      .from("signs")
      .update({
        status: "approved",
        category: body.category,
        location: body.location ?? null,
        license: body.license,
        license_url: body.license_url ?? null,
        source_url: body.source_url ?? null,
        author: body.author,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", signId);
    if (signErr) throw signErr;
    log.info("sign_approved", { sign: signId, admin: user.id, items: itemRows.length, forced: body.force, unknownWords: unknown.length });
    return NextResponse.json({ ok: true, items: itemRows.length });
  } catch (e) {
    return errorResponse(e, "/api/admin/signs/[id]/approve");
  }
}
