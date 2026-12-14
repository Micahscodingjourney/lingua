/**
 * POST /api/admin/signs/:id/approve
 * Saves the admin-corrected tags in one approve_sign() transaction: inserts
 * each new word (a DB trigger links it to its characters and flags unknown
 * glyphs; existing words are left untouched), replaces the sign's items, stores
 * license and author, and marks the sign approved. Refuses with 409 when a
 * face or plate is flagged or a word has glyphs Lingua doesn't teach, unless
 * `force` is set (forced words still never reach the feed).
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { createAdminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/server/log";
import { errorResponse, HttpError, requireAdmin } from "@/lib/server/db";
import { MEDIA_KINDS, SIGN_CATEGORIES } from "@/lib/server/tagging";

const Point = z.tuple([z.number().min(0), z.number().min(0)]);
const Quad = z.tuple([Point, Point, Point, Point]);

const Body = z.object({
  category: z.enum(SIGN_CATEGORIES),
  kind: z.enum(MEDIA_KINDS).optional(),
  /** Source title (e.g. the Commons file name), shown in the credit line. */
  title: z.string().max(300).optional(),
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
        quad: Quad.optional(),
        char_boxes: z.array(z.object({ ch: z.string().min(1).max(2), quad: Quad })).max(40).optional(),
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

    const payload = {
      category: body.category,
      kind: body.kind ?? null,
      title: body.title ?? null,
      location: body.location ?? null,
      license: body.license,
      license_url: body.license_url ?? null,
      source_url: body.source_url ?? null,
      author: body.author,
      reviewed_by: user.id,
      force: body.force,
      items: body.items.map((it) => ({
        text: it.text,
        reading: it.reading,
        meaning: it.meaning,
        bbox_x: it.bbox.x,
        bbox_y: it.bbox.y,
        bbox_w: it.bbox.w,
        bbox_h: it.bbox.h,
        quad: it.quad ?? null,
        char_boxes: it.char_boxes ?? null,
        question_type: it.question_type,
        prompt: it.prompt ?? null,
        // Pick-the-answer for both meaning and reading: beginners often have no Japanese keyboard.
        choices:
          it.question_type === "meaning" ? [it.meaning, ...it.distractors]
          : it.question_type === "reading" ? [it.reading, ...it.reading_distractors]
          : [],
        answer: it.question_type === "reading" ? it.reading : it.question_type === "meaning" ? it.meaning : it.text,
      })),
    };

    // One transaction in the DB: words are inserted only if missing (seeded
    // words keep their meaning), items replaced, sign marked approved.
    const { data, error } = await createAdminClient().rpc("approve_sign", { p_sign: signId, p_payload: payload });
    if (error) {
      if (error.code === "P0001" && error.message === "unknown_characters") {
        let words: unknown = error.details;
        try {
          words = JSON.parse(error.details);
        } catch {}
        return NextResponse.json({ error: "unknown_characters", words }, { status: 409 });
      }
      if (error.code === "22023") throw new HttpError(400, error.message || "bbox_out_of_bounds");
      if (error.code === "P0002") throw new HttpError(404, "sign_not_found");
      throw error;
    }
    const rows = (data ?? []) as { has_unknown_glyphs?: boolean }[];
    const unknownWords = rows.filter((r) => r.has_unknown_glyphs).length;
    log.info("sign_approved", { sign: signId, admin: user.id, items: payload.items.length, forced: body.force, unknownWords });
    return NextResponse.json({ ok: true, items: payload.items.length });
  } catch (e) {
    return errorResponse(e, "/api/admin/signs/[id]/approve");
  }
}
