/**
 * GET    /api/watch/:id → { video, words, canListen, knows }
 * PUT    /api/watch/:id → save the place in the video and what happened to each word
 * DELETE /api/watch/:id → take it off the shelf
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { MAX_BATCHES, MAX_MOMENTS } from "@/lib/lingua/watch/saver";
import { isSceneId } from "@/lib/lingua/watch/scenes";
import { MAX_TRANSCRIPT_LINES } from "@/lib/lingua/watch/transcript";
import { errorResponse, requireUser } from "@/lib/server/db";
import { getKnows, getVideo, getWords, toLadder } from "@/lib/server/watch/learner";
import { saveSitting } from "@/lib/server/watch/save";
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

const Moment = z.object({
  base: z.string().min(1).max(60),
  event: z.enum(["english", "spot", "said", "helped", "missed", "known", "skipped"]),
  // A long meaning shouldn't cost the learner the rest of the sitting.
  reading: z.string().max(1000).transform(clip).optional(),
  meaning: z.string().max(1000).transform(clip).optional(),
  atMs: z.number().int().min(0).max(86_400_000).optional(),
});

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
  batches: z
    .array(z.object({ id: z.uuid(), moments: z.array(Moment).max(MAX_MOMENTS) }))
    .max(MAX_BATCHES)
    .default([]),
});

export async function PUT(req: Request, ctx: Context) {
  try {
    const { user } = await requireUser();
    const id = VideoId.parse((await ctx.params).id);
    const { finished = false, batches, title, channel, positionMs, durationMs, nudgeMs, script, fixes } = Body.parse(await req.json());
    // What wasn't sent drops out of the JSON and stays as it is.
    const patch = { title, channel, position_ms: positionMs, duration_ms: durationMs, nudge_ms: nudgeMs, script, fixes };
    return NextResponse.json(await saveSitting(user.id, id, { patch, finished, batches }));
  } catch (e) {
    return errorResponse(e, "/api/watch/[id]");
  }
}

export async function DELETE(_req: Request, ctx: Context) {
  try {
    const { user } = await requireUser();
    const id = VideoId.parse((await ctx.params).id);
    const films = createAdminClient().from("watched_videos");
    // A finished scene has paid its XP. Forgetting that would pay it again, so only its place goes.
    const { error } = await (isSceneId(id) ? films.update({ position_ms: 0 }) : films.delete()).eq("user_id", user.id).eq("video_id", id);
    if (error && !isMissingTable(error)) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e, "/api/watch/[id]");
  }
}
