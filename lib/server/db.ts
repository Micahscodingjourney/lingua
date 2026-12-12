/**
 * Data access for the backend. Table and column names follow the schema
 * owned by the DB workstream (supabase/migrations). Every query here runs as
 * the signed-in user, so RLS applies; admin work uses lib/supabase/admin.ts.
 */
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { errorFields, log } from "./log";
import { applyActivity, type ModuleInfo, type Tier } from "./progress";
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
  current_tier: Tier | null;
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

/** Add XP and record today's activity for the streak. Returns the XP actually granted, streak bonus included. */
export async function awardXp(supabase: SupabaseClient, userId: string, amount: number, now = new Date()) {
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

export async function getLearnedSet(supabase: SupabaseClient, userId: string): Promise<Set<number>> {
  const { data, error } = await supabase.from("learned_characters").select("character_id").eq("user_id", userId);
  if (error) throw error;
  return new Set((data ?? []).map((r: { character_id: number }) => r.character_id));
}

export async function getModules(supabase: SupabaseClient): Promise<ModuleInfo[]> {
  const { data, error } = await supabase.from("modules").select("id, script, tier, order, characters(id)");
  if (error) throw error;
  return (data ?? []).map((m: { id: number; script: ModuleInfo["script"]; tier: Tier | null; order: number; characters: { id: number }[] }) => ({
    id: m.id,
    script: m.script,
    tier: m.tier,
    order: m.order,
    character_ids: (m.characters ?? []).map((c) => c.id),
  }));
}

export async function getReview(supabase: SupabaseClient, userId: string, characterId: number, skill: Skill): Promise<ReviewRow | null> {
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

export async function insertAttempt(
  supabase: SupabaseClient,
  a: { user_id: string; character_id: number; skill: "trace" | "blind" | "read"; score: number; mistakes_per_stroke: number[] | null; xp_awarded: number },
) {
  const { error } = await supabase.from("attempts").insert(a);
  if (error) throw error;
}
