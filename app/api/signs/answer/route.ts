/**
 * POST /api/signs/answer { signItemId, value?, tap?: {x,y} }
 * Checks a sign quiz answer, awards XP, and returns the full word so the
 * client can show the reading, meaning and the "write it" trace.
 * Learners have no SELECT on sign_items.answer (#6), so the item is read
 * with the service role, filtered to approved signs.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { createAdminClient } from "@/lib/supabase/admin";
import { awardXp, errorResponse, HttpError, requireUser } from "@/lib/server/db";
import { log } from "@/lib/server/log";
import { XP } from "@/lib/server/progress";
import { checkSignAnswer, type BBox, type SignQuestionType } from "@/lib/server/signs";

const Body = z.object({
  signItemId: z.string().uuid(),
  value: z.string().max(200).optional(),
  tap: z.object({ x: z.number(), y: z.number() }).optional(),
});

interface Row {
  id: string;
  question_type: SignQuestionType;
  bbox: BBox;
  answer: string;
  word: { text: string; reading: string; meaning: string } | null;
}

export async function POST(req: Request) {
  try {
    const { user } = await requireUser();
    const body = Body.parse(await req.json());
    const { data, error } = await createAdminClient()
      .from("sign_items_with_bbox")
      .select("id, question_type, bbox, answer, word:words(text, reading, meaning), sign:signs!inner(status)")
      .eq("id", body.signItemId)
      .eq("sign.status", "approved")
      .single();
    if (error || !data) throw new HttpError(404, "sign_item_not_found");
    const item = data as unknown as Row;
    const correct = checkSignAnswer(item, body);
    const xp = correct ? await awardXp(user.id, XP.signCorrect) : null;
    log.info("sign_answered", { user: user.id, item: body.signItemId, type: item.question_type, correct });
    return NextResponse.json({ correct, word: item.word, bbox: item.bbox, xp });
  } catch (e) {
    return errorResponse(e, "/api/signs/answer");
  }
}
