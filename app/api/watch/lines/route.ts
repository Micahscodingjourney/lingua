/**
 * POST /api/watch/lines { lines, depth }
 * Subtitle lines into words with readings and meanings.
 * - quick: the whole script at once, from the word list. No limit, no cost.
 * - full: up to 60 lines, with meanings and a translation that fit each
 *   sentence. Answers 503 when Claude can't help, so the player keeps the
 *   quick version.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { MAX_TRANSCRIPT_LINES } from "@/lib/lingua/watch/transcript";
import { errorResponse, HttpError, requireUser } from "@/lib/server/db";
import { errorFields, log } from "@/lib/server/log";
import { markKnown, quick } from "@/lib/server/watch/annotate";
import { getLearnedKanji } from "@/lib/server/watch/learner";
import { explain } from "@/lib/server/watch/prepare";

export const maxDuration = 60;

const Line = z.object({ start: z.number().int().min(0), end: z.number().int().min(0), text: z.string().min(1).max(200) });
const Body = z.discriminatedUnion("depth", [
  z.object({ depth: z.literal("quick"), lines: z.array(Line).min(1).max(MAX_TRANSCRIPT_LINES) }),
  z.object({ depth: z.literal("full"), lines: z.array(Line).min(1).max(60) }),
]);

export async function POST(req: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = Body.parse(await req.json());
    const learned = getLearnedKanji(supabase, user.id);
    if (body.depth === "quick") return NextResponse.json({ lines: markKnown(await quick(body.lines), await learned) });
    try {
      return NextResponse.json({ lines: markKnown(await explain(user.id, body.lines), await learned) });
    } catch (e) {
      if (e instanceof HttpError) throw e;
      log.warn("gloss_failed", errorFields(e));
      throw new HttpError(503, "meanings_unavailable");
    }
  } catch (e) {
    return errorResponse(e, "/api/watch/lines");
  }
}
