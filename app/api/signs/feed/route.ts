/**
 * GET /api/signs/feed?category=trains&limit=20
 * "Japan in the Wild": sign items whose highlighted word uses only learned
 * characters. The filter runs in the get_sign_feed RPC; answers are stripped.
 */
import { NextResponse } from "next/server";
import { errorResponse, getLearnedSet, getModules, getProfile, HttpError, requireUser } from "@/lib/server/db";
import { computeProgress } from "@/lib/server/progress";
import type { SignItem } from "@/lib/server/signs";

export async function GET(req: Request) {
  try {
    const { supabase, user } = await requireUser();
    const params = new URL(req.url).searchParams;
    const [profile, learned, modules] = await Promise.all([getProfile(supabase, user.id), getLearnedSet(supabase, user.id), getModules(supabase)]);
    if (!computeProgress(modules, learned, profile.current_tier).signQuizUnlocked) throw new HttpError(403, "sign_quiz_locked");

    const { data, error } = await supabase.rpc("get_sign_feed", {
      p_user: user.id,
      p_limit: Math.min(Number(params.get("limit") ?? 20) || 20, 50),
      p_category: params.get("category"),
    });
    if (error) throw error;
    const items = ((data ?? []) as SignItem[]).map(({ answer: _a, ...item }) => ({
      ...item,
      // Find-it and write questions need the box; meaning and reading only need the highlight.
      word: { text: item.word.text, character_ids: item.word.character_ids },
    }));
    return NextResponse.json({ items });
  } catch (e) {
    return errorResponse(e, "/api/signs/feed");
  }
}
