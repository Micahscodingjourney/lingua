/**
 * POST /api/watch/lines { lines, depth }
 * Subtitle lines into words with readings and meanings.
 * - quick: the whole script at once, from the word list. No limit, no cost.
 * - full: up to 60 lines, with meanings and a translation that fit each
 *   sentence. When Claude can't help, the player keeps the quick version.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { MAX_TRANSCRIPT_LINES } from "@/lib/lingua/watch/transcript";
import { errorResponse, requireUser } from "@/lib/server/db";
import { markKnown, quick } from "@/lib/server/watch/annotate";
import { getLearnedKanji } from "@/lib/server/watch/learner";
import { explain, forThePlayer } from "@/lib/server/watch/prepare";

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
    const lines = body.depth === "quick" ? await quick(body.lines) : await explain(user.id, body.lines);
    return NextResponse.json({ lines: markKnown(lines, await learned) });
  } catch (e) {
    return errorResponse(forThePlayer(e), "/api/watch/lines");
  }
}
