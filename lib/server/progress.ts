/**
 * Unlock rules, XP and streaks. Pure functions; route handlers load the data.
 *
 * Path: hiragana -> katakana -> kanji N5 -> N4 -> N3 -> N2 -> N1.
 * - A module unlocks when 80% of the previous module is Learned.
 * - The first module of a stage also needs 80% of the previous stage Learned.
 * - The sign quiz opens once katakana is 80% Learned.
 * - A placement result (profiles.current_tier) treats every stage before that tier as unlocked.
 *
 * The DB's module_progress() only applies the module-to-module rule; this
 * file is the source of truth for /api/progress because it also enforces
 * the stage-level 80% gates the spec asks for.
 */

export type Script = "hiragana" | "katakana" | "kanji";
export type Tier = "N5" | "N4" | "N3" | "N2" | "N1";
/** profiles.current_tier values. */
export type PathTier = "hiragana" | "katakana" | Tier;

export const UNLOCK_RATIO = 0.8;
export const TIERS: Tier[] = ["N5", "N4", "N3", "N2", "N1"];
export const CHECKPOINT_EVERY = 3;

export interface ModuleInfo {
  id: string;
  script: Script;
  tier: PathTier; // modules.tier: 'hiragana' | 'katakana' | 'N5'..'N1'
  order: number; // modules.sort_order (global)
  character_ids: string[];
}

export type StageKey = "hiragana" | "katakana" | `kanji:${Tier}`;
export const STAGES: StageKey[] = ["hiragana", "katakana", ...TIERS.map((t) => `kanji:${t}` as StageKey)];

export const stageOf = (m: Pick<ModuleInfo, "script" | "tier">): StageKey =>
  m.script === "kanji" ? (`kanji:${m.tier}` as StageKey) : m.script;

/** Map profiles.current_tier to the stage it starts at. */
export const stageOfTier = (t: PathTier): StageKey => (t === "hiragana" || t === "katakana" ? t : (`kanji:${t}` as StageKey));

export function learnedRatio(ids: string[], learned: Set<string>): number {
  if (ids.length === 0) return 0;
  return ids.filter((id) => learned.has(id)).length / ids.length;
}

export interface ModuleStatus {
  id: string;
  stage: StageKey;
  unlocked: boolean;
  learnedRatio: number;
  isCheckpoint: boolean;
}

export interface ProgressSummary {
  modules: ModuleStatus[];
  stages: Record<StageKey, { learnedRatio: number; unlocked: boolean; total: number }>;
  signQuizUnlocked: boolean;
}

/** current_tier from placement: "N4" means hiragana, katakana and N5 are skipped (unlocked). */
export function computeProgress(modules: ModuleInfo[], learned: Set<string>, placementTier: PathTier = "hiragana"): ProgressSummary {
  const placementIdx = STAGES.indexOf(stageOfTier(placementTier));
  const sorted = [...modules].sort(
    (a, b) => STAGES.indexOf(stageOf(a)) - STAGES.indexOf(stageOf(b)) || a.order - b.order,
  );

  const stageIds = new Map<StageKey, string[]>();
  for (const m of sorted) stageIds.set(stageOf(m), [...(stageIds.get(stageOf(m)) ?? []), ...m.character_ids]);
  const stageRatio = (s: StageKey) => learnedRatio(stageIds.get(s) ?? [], learned);

  const stageUnlocked = (s: StageKey): boolean => {
    const i = STAGES.indexOf(s);
    if (i === 0 || i <= placementIdx) return true;
    // Skip empty stages (e.g. no N2 content seeded yet).
    for (let j = i - 1; j >= 0; j--) {
      const prev = STAGES[j];
      if (!(stageIds.get(prev)?.length)) continue;
      return stageRatio(prev) >= UNLOCK_RATIO && stageUnlocked(prev);
    }
    return true;
  };

  const statuses: ModuleStatus[] = [];
  const posInStage = new Map<StageKey, number>();
  let prev: ModuleInfo | null = null;
  for (const m of sorted) {
    const stage = stageOf(m);
    const pos = (posInStage.get(stage) ?? 0) + 1;
    posInStage.set(stage, pos);
    const ratio = learnedRatio(m.character_ids, learned);
    let unlocked: boolean;
    if (STAGES.indexOf(stage) < placementIdx) unlocked = true;
    else if (pos === 1) unlocked = stageUnlocked(stage);
    // An empty module (no seeded characters yet) never blocks the next one.
    else unlocked = !!prev && statuses[statuses.length - 1].unlocked && (prev.character_ids.length === 0 || learnedRatio(prev.character_ids, learned) >= UNLOCK_RATIO);
    statuses.push({ id: m.id, stage, unlocked, learnedRatio: ratio, isCheckpoint: pos % CHECKPOINT_EVERY === 0 });
    prev = m;
  }

  const stages = Object.fromEntries(
    STAGES.map((s) => [s, { learnedRatio: stageRatio(s), unlocked: stageUnlocked(s), total: stageIds.get(s)?.length ?? 0 }]),
  ) as ProgressSummary["stages"];

  return {
    modules: statuses,
    stages,
    signQuizUnlocked: placementIdx >= STAGES.indexOf("kanji:N5") || stageRatio("katakana") >= UNLOCK_RATIO,
  };
}

// ---------- XP ----------

export const XP = {
  lessonComplete: 20,
  traceStep: { clean: 5, pass: 3, repeat: 0 },
  blindWrite: { clean: 15, pass: 10, repeat: 0 },
  readCorrect: 5,
  reviewWrite: { clean: 8, pass: 5, repeat: 1 },
  reviewRead: 4,
  phrase: { hear: 3, say: 5 },
  signCorrect: 10,
  signWriteBonus: 5,
  checkpointPass: 50,
  /** Daily bonus = min(streak, 10) * 2, once per day. */
  streakBonusPerDay: 2,
  streakBonusCap: 10,
} as const;

// ---------- Streaks ----------

/** YYYY-MM-DD for `now` in the learner's IANA time zone. */
export function localDate(now: Date, timeZone = "UTC"): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export interface StreakState {
  streak: number;
  longest_streak: number;
  last_active_date: string | null;
}

/**
 * Apply one day of activity. Same day: unchanged. Next day: +1. Gap: reset to 1.
 * Returns the bonus XP to grant (only on the first activity of a day).
 */
export function applyActivity(s: StreakState, now: Date, timeZone = "UTC"): StreakState & { bonusXp: number; newDay: boolean } {
  const today = localDate(now, timeZone);
  const gap = s.last_active_date ? dayDiff(s.last_active_date, today) : Infinity;
  // Same day, or the time zone moved backward (Tokyo Jan 6, then LA Jan 5):
  // no change, no second bonus, and last_active_date never moves back.
  if (gap <= 0) return { ...s, bonusXp: 0, newDay: false };
  const streak = gap === 1 ? s.streak + 1 : 1;
  return {
    streak,
    longest_streak: Math.max(s.longest_streak, streak),
    last_active_date: today,
    bonusXp: Math.min(streak, XP.streakBonusCap) * XP.streakBonusPerDay,
    newDay: true,
  };
}

/** Streak as displayed: a streak whose last day is before yesterday has lapsed. */
export function displayStreak(s: StreakState, now: Date, timeZone = "UTC"): number {
  if (!s.last_active_date) return 0;
  return dayDiff(s.last_active_date, localDate(now, timeZone)) <= 1 ? s.streak : 0;
}
