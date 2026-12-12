/**
 * POST /api/admin/signs/:id/approve
 * Saves the admin-corrected tags: upserts words (and word_characters),
 * replaces the sign's sign_items, and marks the sign approved. Approval is
 * refused when a face/plate is flagged or a word has unknown characters,
 * unless `force` is set.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { createAdminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/server/log";
import { errorResponse, HttpError, requireAdmin } from "@/lib/server/db";
import { linkCharacters, SIGN_CATEGORIES } from "@/lib/server/tagging";

const Body = z.object({
  category: z.enum(SIGN_CATEGORIES),
  location: z.string().max(200).optional(),
  license: z.string().min(1),
  license_url: z.string().url().optional(),
  author: z.string().min(1),
  contains_faces_or_plates: z.boolean(),
  force: z.boolean().default(false),
  items: z
    .array(
      z.object({
        text: z.string().min(1),
        reading: z.string().min(1),
        meaning: z.string().min(1),
        bbox: z.object({ x: z.number().int().min(0), y: z.number().int().min(0), w: z.number().int().min(1), h: z.number().int().min(1) }),
        question_type: z.enum(["meaning", "reading", "find", "write"]),
        prompt: z.string().optional(),
        choices: z.array(z.string()).optional(),
      }),
    )
    .min(1),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAdmin();
    const { id } = await ctx.params;
    const signId = Number(id);
    const body = Body.parse(await req.json());
    if (body.contains_faces_or_plates && !body.force) throw new HttpError(409, "blur_faces_or_plates_first");

    const admin = createAdminClient();
    const { data: chars } = await admin.from("characters").select("id, glyph");
    const glyphToId = new Map((chars ?? []).map((c: { id: number; glyph: string }) => [c.glyph, c.id]));
    const linked = body.items.map((i) => ({ ...i, ...linkCharacters(i.text, glyphToId) }));
    const missing = linked.filter((l) => l.missing.length || !l.character_ids.length);
    if (missing.length && !body.force) {
      return NextResponse.json({ error: "unknown_characters", words: missing.map((m) => ({ text: m.text, missing: m.missing })) }, { status: 409 });
    }

    const itemRows = [];
    for (const it of linked) {
      const { data: word, error } = await admin
        .from("words")
        .upsert({ text: it.text, reading: it.reading, meaning: it.meaning, character_ids: it.character_ids }, { onConflict: "text,reading" })
        .select("id")
        .single();
      if (error) throw error;
      await admin.from("word_characters").delete().eq("word_id", word.id);
      if (it.character_ids.length) {
        const { error: wcErr } = await admin.from("word_characters").insert(it.character_ids.map((cid, position) => ({ word_id: word.id, character_id: cid, position })));
        if (wcErr) throw wcErr;
      }
      itemRows.push({
        sign_id: signId,
        word_id: word.id,
        bbox: it.bbox,
        question_type: it.question_type,
        prompt: it.prompt ?? null,
        choices: it.choices ?? null,
        answer: it.question_type === "reading" ? it.reading : it.meaning,
      });
    }

    await admin.from("sign_items").delete().eq("sign_id", signId);
    const { error: itemsErr } = await admin.from("sign_items").insert(itemRows);
    if (itemsErr) throw itemsErr;
    const { error: signErr } = await admin
      .from("signs")
      .update({ status: "approved", category: body.category, location: body.location ?? null, license: body.license, license_url: body.license_url ?? null, author: body.author, reviewed_by: user.id })
      .eq("id", signId);
    if (signErr) throw signErr;
    log.info("sign_approved", { sign: signId, admin: user.id, items: itemRows.length, forced: body.force });
    return NextResponse.json({ ok: true, items: itemRows.length });
  } catch (e) {
    return errorResponse(e, "/api/admin/signs/[id]/approve");
  }
}
