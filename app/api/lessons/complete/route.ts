/**
 * POST /api/lessons/complete
 * Called once per character at the end of the five-step loop. Records the
 * trace, blind-write and read attempts, creates the character's write and
 * read FSRS cards (first review graded from this lesson), and awards XP.
 * XP is granted only the first time a character's lesson is completed, so
 * replaying the request can't farm XP; re-takes still regrade the cards.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { assertCharacterUnlocked, assertStrokeCount, awardXp, errorResponse, getReview, insertAttempts, requireUser, upsertReviews } from "@/lib/server/db";
import { XP } from "@/lib/server/progress";
import { scoreTrace } from "@/lib/server/scoring";
import { log } from "@/lib/server/log";
import { gradeReview, newReviewRow, ratingForRead, ratingForWrite } from "@/lib/server/srs";

const Body = z.object({
  characterId: z.string().min(1).max(64),
  trace: z.array(z.number().int().min(0)).min(1),
  blind: z.array(z.number().int().min(0)).min(1),
  read: z.object({ correct: z.boolean(), responseMs: z.number().int().min(0).optional(), typed: z.boolean().optional() }),
  durationMs: z.number().int().min(0).optional(),
});

export async function POST(req: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = Body.parse(await req.json());
    const now = new Date();
    const { strokeCount } = await assertCharacterUnlocked(supabase, user.id, body.characterId);
    assertStrokeCount(body.trace, strokeCount);
    assertStrokeCount(body.blind, strokeCount);
    const trace = scoreTrace(body.trace);
    const blind = scoreTrace(body.blind);

    // Re-taking a lesson must not reset existing SRS progress.
    const [existingWrite, existingRead] = await Promise.all([
      getReview(supabase, user.id, body.characterId, "write"),
      getReview(supabase, user.id, body.characterId, "read"),
    ]);
    const firstTime = !existingWrite && !existingRead;
    const xpTrace = firstTime ? XP.traceStep[trace.grade] : 0;
    const xpBlind = firstTime ? XP.blindWrite[blind.grade] : 0;
    const xpRead = firstTime && body.read.correct ? XP.readCorrect : 0;
    const write = gradeReview(existingWrite ?? newReviewRow(user.id, body.characterId, "write", now), ratingForWrite(blind.grade, blind.hintsShown), now);
    const read = gradeReview(existingRead ?? newReviewRow(user.id, body.characterId, "read", now), ratingForRead(body.read.correct, body.read.responseMs, body.read.typed), now);
    await upsertReviews(supabase, [write, read]);

    await insertAttempts([
      { user_id: user.id, character_id: body.characterId, skill: "trace", score: trace.score, mistakes_per_stroke: body.trace, xp_awarded: xpTrace },
      { user_id: user.id, character_id: body.characterId, skill: "blind", score: blind.score, mistakes_per_stroke: body.blind, xp_awarded: xpBlind },
      { user_id: user.id, character_id: body.characterId, skill: "read", score: body.read.correct ? 100 : 0, mistakes_per_stroke: [], xp_awarded: xpRead },
    ]);

    const xp = await awardXp(user.id, xpTrace + xpBlind + xpRead + (firstTime ? XP.lessonComplete : 0), now);
    log.info("lesson_complete", { user: user.id, character: body.characterId, trace: trace.score, blind: blind.score, read: body.read.correct, firstTime, xp: xp.granted });
    return NextResponse.json({ trace, blind, read: body.read, reviews: { write: write.due, read: read.due }, xp });
  } catch (e) {
    return errorResponse(e, "/api/lessons/complete");
  }
}
