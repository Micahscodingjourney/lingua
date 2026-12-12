/**
 * POST /api/reviews/grade
 * write: { characterId, skill: "write", mistakesPerStroke: number[] }
 * read:  { characterId, skill: "read", correct: boolean, responseMs?: number }
 * The server computes the score and FSRS rating; clients never send a rating.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { assertStrokeCount, awardXp, errorResponse, getReview, getStrokeCount, HttpError, insertAttempts, requireUser, upsertReviews } from "@/lib/server/db";
import { XP } from "@/lib/server/progress";
import { scoreTrace } from "@/lib/server/scoring";
import { log } from "@/lib/server/log";
import { gradeReview, isSkillLearned, ratingForRead, ratingForWrite } from "@/lib/server/srs";

const Body = z.discriminatedUnion("skill", [
  z.object({ characterId: z.string().min(1).max(64), skill: z.literal("write"), mistakesPerStroke: z.array(z.number().int().min(0)).min(1), durationMs: z.number().int().min(0).optional() }),
  z.object({ characterId: z.string().min(1).max(64), skill: z.literal("read"), correct: z.boolean(), responseMs: z.number().int().min(0).optional(), typed: z.boolean().optional() }),
]);

export async function POST(req: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = Body.parse(await req.json());
    const now = new Date();
    const row = await getReview(supabase, user.id, body.characterId, body.skill);
    if (!row) throw new HttpError(404, "no_review_card");

    let rating, score: number, xpAmount: number, mistakes: number[] = [];
    if (body.skill === "write") {
      assertStrokeCount(body.mistakesPerStroke, await getStrokeCount(supabase, body.characterId));
      const t = scoreTrace(body.mistakesPerStroke);
      rating = ratingForWrite(t.grade, t.hintsShown);
      score = t.score;
      xpAmount = XP.reviewWrite[t.grade];
      mistakes = body.mistakesPerStroke;
    } else {
      rating = ratingForRead(body.correct, body.responseMs, body.typed);
      score = body.correct ? 100 : 0;
      xpAmount = body.correct ? XP.reviewRead : 0;
    }

    // Early reviews still reschedule, but only due cards earn XP, so a loop can't farm it.
    const wasDue = new Date(row.due) <= now;
    if (!wasDue) xpAmount = 0;
    const next = gradeReview(row, rating, now);
    await upsertReviews(supabase, [next]);
    await insertAttempts([{ user_id: user.id, character_id: body.characterId, skill: body.skill === "write" ? "blind" : "read", score, mistakes_per_stroke: mistakes, xp_awarded: xpAmount }]);
    const xp = await awardXp(user.id, xpAmount, now);
    log.info("review_graded", { user: user.id, character: body.characterId, skill: body.skill, score, rating, wasDue, state: next.state, nextDue: next.due });
    return NextResponse.json({ score, rating, nextDue: next.due, skillLearned: isSkillLearned(next), xp });
  } catch (e) {
    return errorResponse(e, "/api/reviews/grade");
  }
}
