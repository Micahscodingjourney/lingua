/**
 * POST /api/watch/:id/listen { stretch } → { lines }
 * Listen to one 45-second stretch of a YouTube video and write down what is
 * said. The player asks for stretches a little ahead of the learner.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { isYouTubeId } from "@/lib/lingua/watch/youtube";
import { errorResponse, HttpError, requireUser } from "@/lib/server/db";
import { errorFields, log } from "@/lib/server/log";
import { markKnown, quick } from "@/lib/server/watch/annotate";
import { getLearnedKanji } from "@/lib/server/watch/learner";
import { hearStretch } from "@/lib/server/watch/prepare";
import { ListenError, type ListenProblem } from "@/lib/server/watch/transcribe";

export const maxDuration = 60;

/** Six hours of video. */
const Body = z.object({ stretch: z.number().int().min(0).max(480) });
const STATUS: Record<ListenProblem, number> = { "not-set-up": 501, busy: 503, unavailable: 422, failed: 502 };

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await ctx.params;
    if (!isYouTubeId(id)) throw new HttpError(404, "video_not_found");
    const { stretch } = Body.parse(await req.json());
    try {
      const [raw, learned] = await Promise.all([hearStretch(user.id, id, stretch), getLearnedKanji(supabase, user.id)]);
      return NextResponse.json({ lines: markKnown(await quick(raw), learned) });
    } catch (e) {
      if (!(e instanceof ListenError)) throw e;
      log.warn("listen_failed", { video: id, stretch, problem: e.problem, ...errorFields(e) });
      throw new HttpError(STATUS[e.problem], `listen_${e.problem.replace("-", "_")}`);
    }
  } catch (e) {
    return errorResponse(e, "/api/watch/[id]/listen");
  }
}
