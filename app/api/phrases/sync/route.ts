/**
 * POST /api/phrases/sync
 * { answers?: PhraseAnswer[], saves?: SavedPhrase[], removes?: string[] }
 *
 * The phone keeps phrase progress itself and works offline. This takes in what
 * it hasn't sent yet and returns the learner's full state. Sending the same
 * answers twice is safe: each is counted once, by its id.
 */
import { NextResponse } from "next/server";
import { awardXp, errorResponse, HttpError, requireUser } from "@/lib/server/db";
import { log } from "@/lib/server/log";
import { changeSavedPhrases, freshAnswers, getPhraseCards, getSavedPhrases, gradeAnswers, recordAnswers, SyncBody } from "@/lib/server/phrases";

export async function POST(req: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = SyncBody.parse(await req.json());
    await changeSavedPhrases(supabase, user.id, body.saves, body.removes);
    const [cards, saved] = await Promise.all([getPhraseCards(supabase, user.id), getSavedPhrases(supabase, user.id)]);
    const fresh = await freshAnswers(supabase, user.id, body.answers, saved);
    if (!fresh.length) return NextResponse.json({ cards, saved, xp: null });

    const graded = gradeAnswers(cards, fresh, Date.now());
    try {
      await recordAnswers(user.id, graded.log, graded.rows);
    } catch (e) {
      // The same batch arrived twice at once. The other request has it.
      if ((e as { code?: string }).code === "23505") throw new HttpError(409, "already_recorded");
      throw e;
    }
    const xp = await awardXp(user.id, graded.xp);
    log.info("phrases_synced", { user: user.id, answers: fresh.length, right: fresh.filter((a) => a.correct).length, saved: body.saves.length, xp: graded.xp });
    return NextResponse.json({ cards: graded.cards, saved, xp });
  } catch (e) {
    return errorResponse(e, "/api/phrases/sync");
  }
}
