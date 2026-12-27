/**
 * Phrase progress on the server. The phone sends what happened (right, wrong,
 * needed help); ratings, schedules and XP are worked out here.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import * as z from "zod/v4";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPhrase } from "@/lib/phrases";
import { MINE, savedId, type SavedPhrase } from "@/lib/phrases/mine";
import { counts, ratingFor, schedule, type PhraseAnswer, type PhraseCard, type PhraseCards, type PhraseSkill } from "@/lib/phrases/schedule";
import { XP } from "./progress";

const DAY = 86_400_000;
/** Answers made offline can be this old. Anything older counts as this old. */
const OLDEST_ANSWER_MS = 60 * DAY;

const at = z.number().int().positive();
const Saved = z.object({
  text: z.string().trim().min(1).max(120),
  reading: z.string().trim().min(1).max(240),
  meaning: z.string().trim().min(1).max(300),
  example: z.string().max(300).optional(),
  exampleMeaning: z.string().max(400).optional(),
  source: z
    .object({ kind: z.literal("video"), videoId: z.string().min(1).max(64), startMs: z.number().int().min(0), endMs: z.number().int().min(0), title: z.string().max(200) })
    .optional(),
  addedAt: at,
});

export const SyncBody = z.object({
  answers: z
    .array(
      z.object({
        id: z.uuid(),
        phraseId: z.string().min(1).max(140),
        skill: z.enum(["hear", "say"]),
        correct: z.boolean(),
        helped: z.boolean(),
        early: z.boolean().optional(),
        at,
      }),
    )
    .max(200)
    .default([]),
  saves: z.array(Saved).max(50).default([]),
  removes: z.array(z.string().min(1).max(120)).max(50).default([]),
});

export interface PhraseCardRow {
  phrase_id: string;
  skill: PhraseSkill;
  due: string;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
}

export function rowsToCards(rows: PhraseCardRow[]): PhraseCards {
  const cards: PhraseCards = {};
  for (const r of rows)
    (cards[r.phrase_id] ??= {})[r.skill] = {
      due: Date.parse(r.due),
      stability: r.stability,
      difficulty: r.difficulty,
      scheduledDays: r.scheduled_days,
      learningSteps: r.learning_steps,
      reps: r.reps,
      lapses: r.lapses,
      state: r.state as PhraseCard["state"],
      lastReview: r.last_review ? Date.parse(r.last_review) : null,
    };
  return cards;
}

export function cardToPhraseRow(phraseId: string, skill: PhraseSkill, c: PhraseCard): PhraseCardRow {
  return {
    phrase_id: phraseId,
    skill,
    due: new Date(c.due).toISOString(),
    stability: c.stability,
    difficulty: c.difficulty,
    scheduled_days: c.scheduledDays,
    learning_steps: c.learningSteps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: c.lastReview == null ? null : new Date(c.lastReview).toISOString(),
  };
}

/**
 * Work out what a batch of answers leads to. Only phrases that were new or due
 * earn XP, so drilling the same card in a loop earns nothing.
 */
export function gradeAnswers(cards: PhraseCards, answers: PhraseAnswer[], now: number) {
  const next: PhraseCards = { ...cards };
  const log: { id: string; phrase_id: string; skill: PhraseSkill; rating: number; xp_awarded: number; answered_at: string }[] = [];
  const touched = new Map<string, PhraseCardRow>();
  const clamped = answers.map((a) => ({ ...a, at: Math.min(now, Math.max(a.at, now - OLDEST_ANSWER_MS)) }));
  for (const a of clamped.sort((x, y) => x.at - y.at)) {
    const before = next[a.phraseId]?.[a.skill];
    const card = schedule(before, a);
    next[a.phraseId] = { ...next[a.phraseId], [a.skill]: card };
    touched.set(`${a.phraseId} ${a.skill}`, cardToPhraseRow(a.phraseId, a.skill, card));
    log.push({
      id: a.id,
      phrase_id: a.phraseId,
      skill: a.skill,
      rating: ratingFor(a),
      xp_awarded: a.correct && counts(before, a.at) ? XP.phrase[a.skill] : 0,
      answered_at: new Date(a.at).toISOString(),
    });
  }
  return { cards: next, rows: [...touched.values()], log, xp: log.reduce((sum, l) => sum + l.xp_awarded, 0) };
}

const PAGE = 1000;

/** Every card a learner holds. The API returns at most 1,000 rows at a time. */
export async function getPhraseCards(supabase: SupabaseClient, userId: string): Promise<PhraseCards> {
  const rows: PhraseCardRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("phrase_cards")
      .select("phrase_id, skill, due, stability, difficulty, scheduled_days, learning_steps, reps, lapses, state, last_review")
      .eq("user_id", userId)
      .order("phrase_id")
      .order("skill")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as PhraseCardRow[]));
    if ((data ?? []).length < PAGE) return rowsToCards(rows);
  }
}

interface SavedRow {
  text: string;
  reading: string;
  meaning: string;
  example: string | null;
  example_meaning: string | null;
  source: SavedPhrase["source"] | null;
  created_at: string;
}

export async function getSavedPhrases(supabase: SupabaseClient, userId: string): Promise<SavedPhrase[]> {
  const { data, error } = await supabase
    .from("saved_phrases")
    .select("text, reading, meaning, example, example_meaning, source, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(PAGE);
  if (error) throw error;
  return ((data ?? []) as SavedRow[]).map((r) => ({
    text: r.text,
    reading: r.reading,
    meaning: r.meaning,
    ...(r.example ? { example: r.example } : {}),
    ...(r.example_meaning ? { exampleMeaning: r.example_meaning } : {}),
    ...(r.source ? { source: r.source } : {}),
    addedAt: Date.parse(r.created_at),
  }));
}

export async function changeSavedPhrases(supabase: SupabaseClient, userId: string, saves: SavedPhrase[], removes: string[]) {
  if (saves.length) {
    const rows = saves.map((s) => ({
      user_id: userId,
      text: s.text,
      reading: s.reading,
      meaning: s.meaning,
      example: s.example ?? null,
      example_meaning: s.exampleMeaning ?? null,
      source: s.source ?? null,
      created_at: new Date(Math.min(s.addedAt, Date.now())).toISOString(),
    }));
    const { error } = await supabase.from("saved_phrases").upsert(rows, { onConflict: "user_id,text", ignoreDuplicates: true });
    if (error) throw error;
  }
  if (removes.length) {
    const { error } = await supabase.from("saved_phrases").delete().eq("user_id", userId).in("text", removes);
    if (error) throw error;
  }
}

/** Drop answers already recorded, and answers to phrases that don't exist. */
export async function freshAnswers(supabase: SupabaseClient, userId: string, answers: PhraseAnswer[], saved: SavedPhrase[]): Promise<PhraseAnswer[]> {
  const mine = new Set(saved.map((s) => savedId(s.text)));
  const real = answers.filter((a) => (a.phraseId.startsWith(MINE) ? mine.has(a.phraseId) : !!getPhrase(a.phraseId)));
  if (!real.length) return [];
  const { data, error } = await supabase.from("phrase_answers").select("id").eq("user_id", userId).in("id", real.map((a) => a.id));
  if (error) throw error;
  const seen = new Set(((data ?? []) as { id: string }[]).map((r) => r.id));
  return real.filter((a) => !seen.has(a.id) && seen.add(a.id));
}

export async function recordAnswers(userId: string, log: unknown[], rows: PhraseCardRow[]) {
  const { error } = await createAdminClient().rpc("record_phrase_answers", { p_user: userId, p_answers: log, p_cards: rows });
  if (error) throw error;
}
