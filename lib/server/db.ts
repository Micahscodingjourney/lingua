/**
 * Data access for the backend. Table and column names follow the schema
 * owned by the DB workstream (supabase/migrations). Reads and review writes
 * run as the signed-in user, so RLS applies. XP, streak and attempt writes
 * use the service role, because learners can't write those columns.
 */
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { errorFields, log } from "./log";
import { applyActivity, computeProgress, type ModuleInfo, type PathTier } from "./progress";
import type { ReviewRow, Skill } from "./srs";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function errorResponse(e: unknown, route = "unknown") {
  if (e instanceof HttpError) {
    if (e.status >= 500) log.error("http_error", { route, status: e.status, ...errorFields(e) });
    else log.info("http_rejected", { route, status: e.status, reason: e.message });
    return NextResponse.json({ error: e.message }, { status: e.status });
  }
  if (e && typeof e === "object" && (e as { code?: string }).code === "23503") {
    log.info("invalid_reference", { route });
    return NextResponse.json({ error: "invalid_reference" }, { status: 400 });
  }
  if (e && typeof e === "object" && "issues" in e) {
    log.info("invalid_body", { route });
    return NextResponse.json({ error: "invalid_body", issues: (e as { issues: unknown }).issues }, { status: 400 });
  }
  log.error("unhandled_error", { route, ...errorFields(e) });
  return NextResponse.json({ error: "internal_error" }, { status: 500 });
}

export async function requireUser(): Promise<{ supabase: SupabaseClient; user: User }> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new HttpError(401, "unauthorized");
  return { supabase, user: data.user };
}

export interface Profile {
  user_id: string;
  xp: number;
  streak: number;
  longest_streak: number;
  last_active_date: string | null;
  timezone: string;
  current_tier: PathTier;
  is_admin: boolean;
}

export async function getProfile(supabase: SupabaseClient, userId: string): Promise<Profile> {
  const { data, error } = await supabase.from("profiles").select("*").eq("user_id", userId).single();
  if (error) throw error;
  return data as Profile;
}

export async function requireAdmin() {
  const ctx = await requireUser();
  const profile = await getProfile(ctx.supabase, ctx.user.id);
  if (!profile.is_admin) throw new HttpError(403, "forbidden");
  return ctx;
}

/**
 * Add XP and record today's activity for the streak. Returns the XP actually
 * granted, streak bonus included. Read-modify-write: fine for one learner on
 * one device; move to an RPC if concurrent writes become a problem.
 */
export async function awardXp(userId: string, amount: number, now = new Date()) {
  const supabase = createAdminClient();
  const p = await getProfile(supabase, userId);
  const s = applyActivity(p, now, p.timezone || "UTC");
  const total = amount + s.bonusXp;
  const { error } = await supabase
    .from("profiles")
    .update({ xp: p.xp + total, streak: s.streak, longest_streak: s.longest_streak, last_active_date: s.last_active_date })
    .eq("user_id", userId);
  if (error) throw error;
  if (s.newDay) log.info("streak_day", { user: userId, streak: s.streak, bonus: s.bonusXp });
  return { granted: total, streakBonus: s.bonusXp, xp: p.xp + total, streak: s.streak };
}

export async function getLearnedSet(supabase: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data, error } = await supabase.from("learned_characters").select("character_id").eq("user_id", userId);
  if (error) throw error;
  return new Set((data ?? []).map((r: { character_id: string }) => r.character_id));
}

export async function getModules(supabase: SupabaseClient): Promise<ModuleInfo[]> {
  const { data, error } = await supabase.from("modules").select("id, script, tier, sort_order, characters(id)").order("sort_order");
  if (error) throw error;
  return (data ?? []).map((m: { id: string; script: ModuleInfo["script"]; tier: PathTier; sort_order: number; characters: { id: string }[] }) => ({
    id: m.id,
    script: m.script,
    tier: m.tier,
    order: m.sort_order,
    character_ids: (m.characters ?? []).map((c) => c.id),
  }));
}

export async function getReview(supabase: SupabaseClient, userId: string, characterId: string, skill: Skill): Promise<ReviewRow | null> {
  const { data, error } = await supabase
    .from("reviews")
    .select("*")
    .eq("user_id", userId)
    .eq("character_id", characterId)
    .eq("skill", skill)
    .maybeSingle();
  if (error) throw error;
  return data as ReviewRow | null;
}

export async function upsertReviews(supabase: SupabaseClient, rows: ReviewRow[]) {
  const { error } = await supabase.from("reviews").upsert(rows, { onConflict: "user_id,character_id,skill" });
  if (error) throw error;
}

export async function insertAttempts(
  rows: { user_id: string; character_id: string; skill: "trace" | "blind" | "read"; score: number; mistakes_per_stroke: number[]; xp_awarded: number }[],
) {
  const { error } = await createAdminClient().from("attempts").insert(rows);
  if (error) throw error;
}

/**
 * Refuse lessons for characters that don't exist (404) or whose module isn't
 * unlocked yet (403), so a client can't learn ahead of the path.
 */
export async function assertCharacterUnlocked(supabase: SupabaseClient, userId: string, characterId: string) {
  const { data: ch, error } = await supabase.from("characters").select("id, module_id, stroke_count").eq("id", characterId).maybeSingle();
  if (error) throw error;
  if (!ch) throw new HttpError(404, "character_not_found");
  const [profile, learned, modules] = await Promise.all([getProfile(supabase, userId), getLearnedSet(supabase, userId), getModules(supabase)]);
  const status = computeProgress(modules, learned, profile.current_tier).modules.find((m) => m.id === ch.module_id);
  if (!status?.unlocked) throw new HttpError(403, "module_locked");
  return { strokeCount: ch.stroke_count as number };
}

/** Stroke count for a character, 404 if it doesn't exist. */
export async function getStrokeCount(supabase: SupabaseClient, characterId: string): Promise<number> {
  const { data, error } = await supabase.from("characters").select("stroke_count").eq("id", characterId).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "character_not_found");
  return data.stroke_count as number;
}

/**
 * The client must report one entry per stroke, or it could send [0] for any
 * character and score "clean". characters.stroke_count must match the stroke
 * files the client loads.
 */
export function assertStrokeCount(mistakesPerStroke: number[], strokeCount: number) {
  if (mistakesPerStroke.length !== strokeCount) throw new HttpError(400, "stroke_count_mismatch");
}
