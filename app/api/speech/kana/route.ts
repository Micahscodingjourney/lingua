/**
 * POST /api/speech/kana { texts } → { kana }
 * How Japanese text sounds, in hiragana. Speech recognition answers in
 * ordinary spelling (雨 or 飴), and answers are checked by sound.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { errorResponse, requireUser } from "@/lib/server/db";
import { toKana } from "@/lib/server/japanese";

const Body = z.object({ texts: z.array(z.string().max(200)).min(1).max(10) });

export async function POST(req: Request) {
  try {
    await requireUser();
    const { texts } = Body.parse(await req.json());
    return NextResponse.json({ kana: await Promise.all(texts.map(toKana)) });
  } catch (e) {
    return errorResponse(e, "/api/speech/kana");
  }
}
