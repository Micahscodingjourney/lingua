/**
 * GET /api/reviews/due?limit=50
 * Due cards for a review session, alternating blind writing and reading and
 * never the same character twice in a row. Each item carries the character so
 * the client can render TraceCard (write) or the reading quiz (read).
 */
import { NextResponse } from "next/server";
import { errorResponse, requireUser } from "@/lib/server/db";
import { orderReviewQueue, type ReviewRow } from "@/lib/server/srs";

export async function GET(req: Request) {
  try {
    const { supabase, user } = await requireUser();
    const limit = Math.min(Number(new URL(req.url).searchParams.get("limit") ?? 50) || 50, 200);
    const { data, error } = await supabase
      .from("reviews")
      .select("*, character:characters(id, glyph, script, jlpt_level, readings_on, readings_kun, meaning, stroke_count)")
      .eq("user_id", user.id)
      .lte("due", new Date().toISOString())
      .order("due", { ascending: true })
      .limit(limit * 2);
    if (error) throw error;
    const queue = orderReviewQueue((data ?? []) as (ReviewRow & { character: unknown })[], limit);
    const { count } = await supabase
      .from("reviews")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .lte("due", new Date().toISOString());
    return NextResponse.json({
      totalDue: count ?? queue.length,
      items: queue.map((r) => ({ characterId: r.character_id, skill: r.skill, due: r.due, state: r.state, character: r.character })),
    });
  } catch (e) {
    return errorResponse(e, "/api/reviews/due");
  }
}
