/** The two things that cost money, each behind the cache and the daily limit. */
import type { RawLine, WatchLine } from "@/lib/lingua/watch/types";
import { HttpError } from "../db";
import { errorFields, log } from "../log";
import { GLOSS_VERSION, GlossError, inContext, quick, WATCH_MODEL, type GlossProblem } from "./annotate";
import { cached, cacheKey, returnStretch, spendStretch, type Stretch } from "./store";
import { LISTEN_MODEL, LISTEN_VERSION, ListenError, listenToStretch, type ListenProblem } from "./transcribe";

const STATUS: Record<ListenProblem | GlossProblem, number> = { "not-set-up": 501, busy: 503, unavailable: 422, failed: 502 };

/** What the player is told when one of them fails: listen_busy, meanings_not_set_up. `about` goes into the log. */
export function forThePlayer(e: unknown, about: Record<string, unknown> = {}): unknown {
  if (!(e instanceof ListenError || e instanceof GlossError)) return e;
  const [event, prefix] = e instanceof ListenError ? ["listen_failed", "listen"] : ["gloss_failed", "meanings"];
  log.warn(event, { ...about, problem: e.problem, ...errorFields(e) });
  return new HttpError(STATUS[e.problem], `${prefix}_${e.problem.replaceAll("-", "_")}`);
}

/**
 * Do it as one of the learner's stretches for today. They get it back when it was turned away at
 * the door (busy, no key, a private video). A failure that may be on the bill counts, or trying
 * over and over would have no limit.
 */
async function onTheirDay<T>(userId: string, kind: Stretch, work: () => Promise<T>): Promise<T> {
  const now = new Date();
  await spendStretch(userId, kind, now);
  try {
    return await work();
  } catch (e) {
    if ((e instanceof ListenError || e instanceof GlossError) && !e.paid) await returnStretch(userId, kind, now);
    throw e;
  }
}

/** What is said in one stretch of a video. */
export const hearStretch = (userId: string, videoId: string, stretch: number): Promise<RawLine[]> =>
  cached(cacheKey("heard", LISTEN_VERSION, LISTEN_MODEL, videoId, String(stretch)), () => onTheirDay(userId, "heard", () => listenToStretch(videoId, stretch)));

/** Lines with meanings that fit each sentence. Times come from the request, so the same words at another moment still hit the cache. */
export async function explain(userId: string, raw: RawLine[]): Promise<WatchLine[]> {
  const texts = raw.map((l) => l.text);
  const explained = await cached(cacheKey("gloss", GLOSS_VERSION, WATCH_MODEL, ...texts), async () => {
    const lines = await quick(raw);
    if (!lines.some((l) => l.words.some((w) => w.base))) return lines;
    return onTheirDay(userId, "explained", () => inContext(lines));
  });
  return raw.map(({ start, end }, i) => ({ ...explained[i], start, end }));
}
