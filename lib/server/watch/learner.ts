/** What a learner brings to a video: kanji they can read, words they have met, videos on their shelf. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Fix, Knows, RawLine, WordState } from "@/lib/lingua/watch/types";
import { getLearnedSet, getProfile } from "../db";
import { errorFields, log } from "../log";
import type { PathTier } from "../progress";
import type { StoredWord } from "./progress";
import { isMissingTable } from "./store";

/** Ids spell out the character: kanji-65e5 is 日. */
export async function getLearnedKanji(supabase: SupabaseClient, userId: string): Promise<Set<string>> {
  try {
    const ids = [...(await getLearnedSet(supabase, userId))].filter((id) => id.startsWith("kanji-"));
    return new Set(ids.map((id) => String.fromCodePoint(parseInt(id.slice("kanji-".length), 16))));
  } catch (e) {
    // Only decides who sees furigana. Showing it to everyone is a fine fallback.
    log.warn("learned_kanji_failed", errorFields(e));
    return new Set();
  }
}

export interface ShelfVideo {
  id: string;
  title: string;
  channel: string;
  positionMs: number;
  durationMs: number | null;
  finished: boolean;
  /** The learner pasted a transcript for it. */
  hasScript: boolean;
  updatedAt: string;
}

interface VideoRow {
  video_id: string;
  title: string;
  channel: string;
  position_ms: number;
  duration_ms: number | null;
  nudge_ms: number;
  finished_at: string | null;
  updated_at: string;
  script?: RawLine[] | null;
  fixes?: Fix[];
}

const toShelf = (r: VideoRow, hasScript: boolean): ShelfVideo => ({
  id: r.video_id,
  title: r.title,
  channel: r.channel,
  positionMs: r.position_ms,
  durationMs: r.duration_ms,
  finished: !!r.finished_at,
  hasScript,
  updatedAt: r.updated_at,
});

/** Reads that come back empty when the watch tables aren't there yet, so the player falls back to this device's memory. */
async function orEmpty<T>(run: () => PromiseLike<{ data: unknown; error: unknown }>, empty: T): Promise<T> {
  const { data, error } = await run();
  if (error) {
    if (isMissingTable(error)) return empty;
    throw error;
  }
  return (data as T | null) ?? empty;
}

const COLUMNS = "video_id, title, channel, position_ms, duration_ms, nudge_ms, finished_at, updated_at";

export async function getShelf(supabase: SupabaseClient, userId: string): Promise<ShelfVideo[]> {
  const rows = await orEmpty<(VideoRow & { first: unknown })[]>(
    // The first line tells whether there is a script without loading all of it.
    () => supabase.from("watched_videos").select(`${COLUMNS}, first:script->0`).eq("user_id", userId).order("updated_at", { ascending: false }).limit(30),
    [],
  );
  return rows.map((r) => toShelf(r, r.first !== null && r.first !== undefined));
}

export async function getVideo(supabase: SupabaseClient, userId: string, videoId: string): Promise<(ShelfVideo & { nudgeMs: number; script: RawLine[] | null; fixes: Fix[] }) | null> {
  const r = await orEmpty<VideoRow | null>(() => supabase.from("watched_videos").select(`${COLUMNS}, script, fixes`).eq("user_id", userId).eq("video_id", videoId).maybeSingle(), null);
  return r && { ...toShelf(r, !!r.script), nudgeMs: r.nudge_ms, script: r.script ?? null, fixes: r.fixes ?? [] };
}

/** The batches of moments already counted for this film. */
export async function getSaves(supabase: SupabaseClient, userId: string, videoId: string): Promise<Set<string>> {
  const r = await orEmpty<{ saves: string[] } | null>(() => supabase.from("watched_videos").select("saves").eq("user_id", userId).eq("video_id", videoId).maybeSingle(), null);
  return new Set(r?.saves);
}

/** The words asked for travel in the address, and an address can only be so long. */
const AT_ONCE = 60;

/** These words, or else the ones met last. */
export async function getWords(supabase: SupabaseClient, userId: string, bases?: string[]): Promise<Map<string, StoredWord>> {
  const some = (part?: string[]) =>
    orEmpty<StoredWord[]>(() => {
      const q = supabase.from("video_words").select("base, reading, meaning, rung, best, seen, said, missed, at_ms").eq("user_id", userId);
      return part ? q.in("base", part) : q.order("updated_at", { ascending: false }).limit(1000);
    }, []);
  const parts = bases ? Array.from({ length: Math.ceil(bases.length / AT_ONCE) }, (_, i) => bases.slice(i * AT_ONCE, (i + 1) * AT_ONCE)) : [undefined];
  const rows = (await Promise.all(parts.map(some))).flat();
  return new Map(rows.map((r) => [r.base, r]));
}

/** Someone learning N4 kanji already knows the most everyday words, so a film needn't put English on them. */
const KNOWS: Partial<Record<PathTier, Knows>> = { N4: 1, N3: 1, N2: 2, N1: 2 };
export async function getKnows(supabase: SupabaseClient, userId: string): Promise<Knows> {
  const profile = await getProfile(supabase, userId).catch(() => null);
  return (profile && KNOWS[profile.current_tier]) ?? 0;
}

/** Just what the player needs to plan the mix. */
export const toLadder = (words: Iterable<StoredWord>): WordState[] => [...words].map(({ base, rung, seen, said, missed }) => ({ base, rung, seen, said, missed }));
