/**
 * What the server remembers for Watch: prepared subtitles, so a stretch of
 * video is only paid for once, and how many new ones a learner used today.
 *
 * Both have a stand-in in memory. Watching keeps working, for one server
 * instance at a time, when the watch tables aren't in the database yet.
 */
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { HttpError } from "../db";
import { errorFields, log } from "../log";

/** New stretches (45 seconds each) one learner may have prepared per day, of each kind. */
export const DAILY_STRETCHES = Number(process.env.WATCH_DAILY_STRETCHES) || 80;

/** Counted apart, so better meanings never use up somebody's subtitles. */
export type Stretch = "heard" | "explained";

/** The watch migration hasn't been run on this database. */
export const isMissingTable = (e: unknown): boolean => ["42P01", "42883", "PGRST205", "PGRST202"].includes((e as { code?: string } | null)?.code ?? "");

let warned = false;
function warnMissing() {
  if (!warned) log.warn("watch_tables_missing", { fix: "run supabase/migrations/20261227000200_watch.sql, 20261227000210_watch_saving.sql and 20261227000220_watch_limits.sql" });
  warned = true;
}

/** Newest entries last, so the first key is the one to drop. */
export class Recent<T> {
  private items = new Map<string, T>();
  constructor(private max: number) {}
  get(key: string): T | undefined {
    const value = this.items.get(key);
    if (value !== undefined) {
      this.items.delete(key);
      this.items.set(key, value);
    }
    return value;
  }
  set(key: string, value: T) {
    this.items.delete(key);
    this.items.set(key, value);
    if (this.items.size > this.max) this.items.delete(this.items.keys().next().value!);
  }
}

const remembered = new Recent<unknown>(300);
const underway = new Map<string, Promise<unknown>>();

export const cacheKey = (kind: string, version: number, ...parts: string[]) => `${kind}:${version}:${createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 40)}`;

/** Whoever asked has had all their stretches for today. That says nothing about the others who are waiting. */
const isTheirLimit = (e: unknown) => e instanceof HttpError && e.status === 429;

/**
 * Look something up, or make it once and remember it. Learners who ask at the
 * same moment share one answer. When the first of them is over the limit, the
 * next one gets a try of their own.
 */
export async function cached<T>(key: string, make: () => Promise<T>): Promise<T> {
  for (;;) {
    const known = remembered.get(key);
    if (known !== undefined) return known as T;
    const running = underway.get(key);
    if (!running) return prepare(key, make);
    try {
      return (await running) as T;
    } catch (e) {
      if (!isTheirLimit(e)) throw e;
    }
  }
}

function prepare<T>(key: string, make: () => Promise<T>): Promise<T> {
  const work = (async () => {
    try {
      const stored = await read<T>(key);
      const value = stored === undefined ? await make() : stored;
      if (stored === undefined) await write(key, value);
      remembered.set(key, value);
      return value;
    } finally {
      underway.delete(key);
    }
  })();
  underway.set(key, work);
  return work;
}

async function read<T>(key: string): Promise<T | undefined> {
  try {
    const { data, error } = await createAdminClient().from("watch_cache").select("lines").eq("key", key).maybeSingle();
    if (error) throw error;
    return (data as { lines: T } | null)?.lines ?? undefined;
  } catch (e) {
    if (isMissingTable(e)) warnMissing();
    else log.warn("watch_cache_read_failed", errorFields(e));
    return undefined;
  }
}

async function write(key: string, lines: unknown) {
  try {
    const { error } = await createAdminClient().from("watch_cache").upsert({ key, lines }, { onConflict: "key", ignoreDuplicates: true });
    if (error) throw error;
  } catch (e) {
    if (isMissingTable(e)) warnMissing();
    else log.warn("watch_cache_write_failed", errorFields(e));
  }
}

const spent = new Recent<number>(5000);
const dayOf = (now: Date) => now.toISOString().slice(0, 10);

/** Count one new stretch against the learner's day, or refuse with 429. */
export async function spendStretch(userId: string, kind: Stretch, now = new Date()) {
  const day = dayOf(now);
  let allowed: boolean;
  try {
    const { data, error } = await createAdminClient().rpc("use_watch_stretch", { p_user: userId, p_day: day, p_kind: kind, p_limit: DAILY_STRETCHES });
    if (error) throw error;
    // Anything but a clear "no" is a yes: a hiccup here shouldn't stop the film.
    allowed = data !== false;
  } catch (e) {
    if (isMissingTable(e)) warnMissing();
    else log.warn("watch_usage_failed", errorFields(e));
    const key = `${userId}:${day}:${kind}`;
    const used = spent.get(key) ?? 0;
    allowed = used < DAILY_STRETCHES;
    if (allowed) spent.set(key, used + 1);
  }
  if (!allowed) throw new HttpError(429, "daily_limit");
}

/** Give a stretch back that never got made. `now` is when it was spent. */
export async function returnStretch(userId: string, kind: Stretch, now = new Date()) {
  const day = dayOf(now);
  try {
    const { error } = await createAdminClient().rpc("return_watch_stretch", { p_user: userId, p_day: day, p_kind: kind });
    if (error) throw error;
  } catch (e) {
    if (isMissingTable(e)) warnMissing();
    else log.warn("watch_usage_failed", errorFields(e));
    const key = `${userId}:${day}:${kind}`;
    spent.set(key, Math.max(0, (spent.get(key) ?? 0) - 1));
  }
}
