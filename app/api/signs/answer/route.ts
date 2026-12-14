/**
 * POST /api/signs/answer { signItemId, value?, tap?: {x,y} }
 * Checks a sign quiz answer, awards XP, and returns the full word so the
 * client can show the reading, meaning and the "write it" trace. At level 3
 * (sign_item_level) any item is asked as find-it, so send `tap`.
 *
 * Learners have no SELECT on sign_items.answer (#6), so the item is read
 * with the service role. Because that skips RLS, this route re-applies the
 * feed's rules itself: the sign must be approved, the sign quiz unlocked,
 * and every character of the word learned.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { createAdminClient } from "@/lib/supabase/admin";
import { awardXp, errorResponse, getLearnedSet, getModules, getProfile, HttpError, requireUser } from "@/lib/server/db";
import { log } from "@/lib/server/log";
import { computeProgress, XP } from "@/lib/server/progress";
import { checkSignAnswer, effectiveQuestionType, isReadyFor, type SignLevel, type SignQuestionType } from "@/lib/server/signs";

/** A correct answer earns XP once per item per rolling day. */
const XP_COOLDOWN_MS = 24 * 60 * 60 * 1000;

const Body = z.object({
  signItemId: z.string().uuid(),
  value: z.string().max(200).optional(),
  tap: z.object({ x: z.number(), y: z.number() }).optional(),
});

interface Row {
  id: string;
  question_type: SignQuestionType;
  bbox_x: number;
  bbox_y: number;
  bbox_w: number;
  bbox_h: number;
  answer: string;
  word: { text: string; reading: string; meaning: string; has_unknown_glyphs: boolean; word_characters: { character_id: string }[] } | null;
  sign: { status: string; width: number; height: number };
}

export async function POST(req: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = Body.parse(await req.json());

    const [{ data, error }, profile, learned, modules] = await Promise.all([
      createAdminClient()
        .from("sign_items")
        .select("id, question_type, bbox_x, bbox_y, bbox_w, bbox_h, answer, word:words(text, reading, meaning, has_unknown_glyphs, word_characters(character_id)), sign:signs!inner(status, width, height)")
        .eq("id", body.signItemId)
        .eq("sign.status", "approved")
        .maybeSingle(),
      getProfile(supabase, user.id),
      getLearnedSet(supabase, user.id),
      getModules(supabase),
    ]);
    if (error) throw error;
    if (!data) throw new HttpError(404, "sign_item_not_found");
    const item = data as unknown as Row;

    if (!computeProgress(modules, learned, profile.current_tier).signQuizUnlocked) throw new HttpError(403, "sign_quiz_locked");
    const charIds = item.word?.word_characters.map((c) => c.character_id) ?? [];
    if (!item.word || item.word.has_unknown_glyphs || !isReadyFor(charIds, learned)) throw new HttpError(403, "sign_item_not_ready");

    // At level 3 the item is asked as find-it (see effectiveQuestionType). The level
    // comes from this learner's own answers, read through RLS as the caller.
    const { data: lvl, error: lvlErr } = await supabase.rpc("sign_item_level", { p_user: user.id, p_item: item.id });
    if (lvlErr) throw lvlErr;
    const level = (lvl ?? 1) as SignLevel;
    const asked = effectiveQuestionType(item.question_type, level);

    const bbox = { x: item.bbox_x, y: item.bbox_y, w: item.bbox_w, h: item.bbox_h };
    const correct = checkSignAnswer({ question_type: asked, bbox, answer: item.answer, image: item.sign }, body);
    // Write items are a practice trace after answering: no XP here and no SRS review.
    let earns = correct && item.question_type !== "write";
    const admin = createAdminClient();
    if (earns) {
      const { count, error: cErr } = await admin
        .from("sign_answers")
        .select("sign_item_id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("sign_item_id", item.id)
        .eq("correct", true)
        .gt("xp_awarded", 0)
        .gte("created_at", new Date(Date.now() - XP_COOLDOWN_MS).toISOString());
      if (cErr) throw cErr;
      earns = (count ?? 0) === 0;
    }
    const xp = earns ? await awardXp(user.id, XP.signCorrect) : null;
    const { error: logErr } = await admin.from("sign_answers").insert({ user_id: user.id, sign_item_id: item.id, correct, xp_awarded: xp?.granted ?? 0 });
    if (logErr) throw logErr;
    log.info("sign_answered", { user: user.id, item: body.signItemId, type: asked, level, correct, xp: xp?.granted ?? 0 });
    const { text, reading, meaning } = item.word;
    return NextResponse.json({ correct, word: { text, reading, meaning }, bbox, xp, level });
  } catch (e) {
    return errorResponse(e, "/api/signs/answer");
  }
}
