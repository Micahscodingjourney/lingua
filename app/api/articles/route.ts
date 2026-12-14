/**
 * GET /api/articles?limit=20
 * Lingua's easy-Japanese news, newest first: for each article the hardest
 * version the learner can read at 95% coverage, or the easiest one marked
 * `assisted` (furigana on unknown kanji). Filter runs in get_reading_feed.
 */
import { NextResponse } from "next/server";
import { errorResponse, requireUser } from "@/lib/server/db";
import { READABLE_COVERAGE } from "@/lib/server/articles";

export async function GET(req: Request) {
  try {
    const { supabase, user } = await requireUser();
    const limit = Math.min(Number(new URL(req.url).searchParams.get("limit") ?? 20) || 20, 50);
    const { data, error } = await supabase.rpc("get_reading_feed", { p_user: user.id, p_limit: limit, p_min: READABLE_COVERAGE });
    if (error) throw error;
    return NextResponse.json({ items: data ?? [] });
  } catch (e) {
    return errorResponse(e, "/api/articles");
  }
}
