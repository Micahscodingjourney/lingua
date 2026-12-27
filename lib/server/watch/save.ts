/** Saves a sitting: the place in the film, what happened to its words, and the XP for both. All of it or nothing. */
import type { Batch } from "@/lib/lingua/watch/client";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProfile, HttpError } from "../db";
import { localDate } from "../progress";
import { getSaves, getWords } from "./learner";
import { applyMoments, xpForTheEnd } from "./progress";
import { isMissingTable } from "./store";

/** Another device can only be faster so many times in a row. */
const TURNS = 5;

export interface Sitting {
  /** New values for the film's row. */
  patch: Record<string, unknown>;
  finished: boolean;
  batches: readonly Batch[];
}

/**
 * Words are moved up the ladder here, from what the player reports, so two
 * devices add up instead of overwriting each other. The database refuses the
 * result when anything it was worked out from has changed since.
 */
export async function saveSitting(userId: string, videoId: string, { patch, finished, batches }: Sitting): Promise<{ saved: boolean; xp: number }> {
  const admin = createAdminClient();
  const today = async () => localDate(new Date(), (await getProfile(admin, userId).catch(() => null))?.timezone || "UTC");
  for (let turn = 0; turn < TURNS; turn++) {
    const counted = batches.length ? await getSaves(admin, userId, videoId) : new Set<string>();
    const fresh = batches.filter((b) => !counted.has(b.id));
    const moments = fresh.flatMap((b) => b.moments);
    const known = moments.length ? await getWords(admin, userId, [...new Set(moments.map((m) => m.base))]) : new Map();
    const { words, xp } = applyMoments(known, moments);
    const endXp = finished ? xpForTheEnd(videoId) : null;
    const { data, error } = await admin.rpc("save_watching", {
      p_user: userId,
      p_video: videoId,
      p_patch: patch,
      p_saves: fresh.map((b) => b.id),
      p_words: words.map((w) => ({ ...w, was: known.get(w.base)?.seen ?? null })),
      p_xp: xp,
      p_end_xp: endXp,
      p_today: xp || endXp ? await today() : null,
    });
    if (error) {
      // Without the tables, the device keeps its own progress.
      if (isMissingTable(error)) return { saved: false, xp: 0 };
      throw error;
    }
    if (data !== null) return { saved: true, xp: data as number };
  }
  throw new HttpError(409, "try_again");
}
