/**
 * GET /api/progress
 * Module and stage unlock state, learned ratios, checkpoints, sign quiz gate,
 * XP and streak (streak shows 0 once a day has been missed).
 */
import { NextResponse } from "next/server";
import { errorResponse, getLearnedSet, getModules, getProfile, requireUser } from "@/lib/server/db";
import { computeProgress, displayStreak } from "@/lib/server/progress";

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    const [profile, learned, modules] = await Promise.all([
      getProfile(supabase, user.id),
      getLearnedSet(supabase, user.id),
      getModules(supabase),
    ]);
    const progress = computeProgress(modules, learned, profile.current_tier);
    return NextResponse.json({
      xp: profile.xp,
      streak: displayStreak(profile, new Date(), profile.timezone || "UTC"),
      longestStreak: profile.longest_streak,
      learnedCount: learned.size,
      ...progress,
    });
  } catch (e) {
    return errorResponse(e, "/api/progress");
  }
}
