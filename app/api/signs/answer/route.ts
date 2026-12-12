/**
 * POST /api/signs/answer { signItemId, value?, tap?: {x,y} }
 * Checks a sign quiz answer, awards XP, and returns the full word so the
 * client can show the reading, meaning and the "write it" trace.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { awardXp, errorResponse, HttpError, requireUser } from "@/lib/server/db";
import { XP } from "@/lib/server/progress";
import { log } from "@/lib/server/log";
import { checkSignAnswer, type SignItem } from "@/lib/server/signs";

const Body = z.object({
  signItemId: z.number().int().positive(),
  value: z.string().max(200).optional(),
  tap: z.object({ x: z.number(), y: z.number() }).optional(),
});

export async function POST(req: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = Body.parse(await req.json());
    const { data, error } = await supabase
      .from("sign_items")
      .select("id, question_type, bbox, answer, word:words(text, reading, meaning, character_ids)")
      .eq("id", body.signItemId)
      .single();
    if (error || !data) throw new HttpError(404, "sign_item_not_found");
    const item = data as unknown as Pick<SignItem, "question_type" | "bbox" | "answer" | "word">;
    const correct = checkSignAnswer(item, body);
    const xp = correct ? await awardXp(supabase, user.id, XP.signCorrect) : null;
    log.info("sign_answered", { user: user.id, item: body.signItemId, type: item.question_type, correct });
    return NextResponse.json({ correct, word: item.word, bbox: item.bbox, xp });
  } catch (e) {
    return errorResponse(e, "/api/signs/answer");
  }
}
