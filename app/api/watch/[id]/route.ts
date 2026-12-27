/**
 * GET    /api/watch/:id → { video, words, canListen, knows }
 * PUT    /api/watch/:id → save the place in the video and what happened to each word
 * DELETE /api/watch/:id → take it off the shelf
 *
 * Words are moved up the ladder here, from the moments the player reports,
 * so two devices add up instead of overwriting each other.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { MAX_TRANSCRIPT_LINES } from "@/lib/lingua/watch/transcript";
import { awardXp, errorResponse, requireUser } from "@/lib/server/db";
import { errorFields, log } from "@/lib/server/log";
import { getKnows, getVideo, getWords, toLadder } from "@/lib/server/watch/learner";
import { applyMoments, xpForTheEnd } from "@/lib/server/watch/progress";
import { isMissingTable } from "@/lib/server/watch/store";
import { canListen } from "@/lib/server/watch/transcribe";
import { createAdminClient } from "@/lib/supabase/admin";

type Context = { params: Promise<{ id: string }> };

const VideoId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export async function GET(_req: Request, ctx: Context) {
  try {
    const { supabase, user } = await requireUser();
    const id = VideoId.parse((await ctx.params).id);
    const [video, words, knows] = await Promise.all([getVideo(supabase, user.id, id), getWords(supabase, user.id), getKnows(supabase, user.id)]);
    return NextResponse.json({ video, words: toLadder(words.values()), canListen: canListen(), knows });
  } catch (e) {
    return errorResponse(e, "/api/watch/[id]");
  }
}

const clip = (s: string) => s.slice(0, 120);

const Body = z.object({
  title: z.string().max(300).optional(),
  channel: z.string().max(200).optional(),
  positionMs: z.number().int().min(0).max(86_400_000).optional(),
  durationMs: z.number().int().min(1).max(86_400_000).optional(),
  nudgeMs: z.number().int().min(-60_000).max(60_000).optional(),
  finished: z.boolean().optional(),
  script: z
    .array(z.object({ start: z.number().int().min(0), end: z.number().int().min(0), text: z.string().min(1).max(200) }))
    .max(MAX_TRANSCRIPT_LINES)
    .nullable()
    .optional(),
  fixes: z
    .array(z.object({ start: z.number().int().min(0).max(86_400_000), text: z.string().max(200) }))
    .max(500)
    .optional(),
  moments: z
    .array(
      z.object({
        base: z.string().min(1).max(60),
        event: z.enum(["english", "spot", "said", "helped", "missed", "known", "skipped"]),
        // A long meaning shouldn't cost the learner the rest of the sitting.
        reading: z.string().max(1000).transform(clip).optional(),
        meaning: z.string().max(1000).transform(clip).optional(),
        atMs: z.number().int().min(0).max(86_400_000).optional(),
      }),
    )
    .max(400)
    .default([]),
});

export async function PUT(req: Request, ctx: Context) {
  try {
    const { supabase, user } = await requireUser();
    const id = VideoId.parse((await ctx.params).id);
    const body = Body.parse(await req.json());
    const now = new Date().toISOString();

    const before = body.finished ? await getVideo(supabase, user.id, id) : null;
    const { error } = await supabase.from("watched_videos").upsert(
      {
        user_id: user.id,
        video_id: id,
        updated_at: now,
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.channel !== undefined ? { channel: body.channel } : {}),
        ...(body.positionMs !== undefined ? { position_ms: body.positionMs } : {}),
        ...(body.durationMs !== undefined ? { duration_ms: body.durationMs } : {}),
        ...(body.nudgeMs !== undefined ? { nudge_ms: body.nudgeMs } : {}),
        ...(body.script !== undefined ? { script: body.script } : {}),
        ...(body.fixes !== undefined ? { fixes: body.fixes } : {}),
        ...(body.finished && !before?.finished ? { finished_at: now } : {}),
      },
      { onConflict: "user_id,video_id" },
    );
    if (error) {
      // Without the tables, the device keeps its own progress.
      if (isMissingTable(error)) return NextResponse.json({ saved: false, xp: 0 });
      throw error;
    }

    let xp = body.finished && !before?.finished ? xpForTheEnd(id) : 0;
    if (body.moments.length) {
      const known = await getWords(supabase, user.id, [...new Set(body.moments.map((m) => m.base))]);
      const result = applyMoments(known, body.moments);
      xp += result.xp;
      const { error: wordError } = await createAdminClient()
        .from("video_words")
        .upsert(
          result.words.map((w) => ({ ...w, user_id: user.id, video_id: id, updated_at: now })),
          { onConflict: "user_id,base" },
        );
      if (wordError) throw wordError;
    }
    if (xp > 0) {
      try {
        await awardXp(user.id, xp);
      } catch (e) {
        // The progress is saved. Don't make the player send it again over XP.
        log.error("watch_xp_failed", { video: id, xp, ...errorFields(e) });
        xp = 0;
      }
    }
    return NextResponse.json({ saved: true, xp });
  } catch (e) {
    return errorResponse(e, "/api/watch/[id]");
  }
}

export async function DELETE(_req: Request, ctx: Context) {
  try {
    const { supabase, user } = await requireUser();
    const id = VideoId.parse((await ctx.params).id);
    const { error } = await supabase.from("watched_videos").delete().eq("user_id", user.id).eq("video_id", id);
    if (error && !isMissingTable(error)) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e, "/api/watch/[id]");
  }
}
