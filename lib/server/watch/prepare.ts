/** The two things that cost money, each behind the cache and the daily limit. */
import type { RawLine, WatchLine } from "@/lib/lingua/watch/types";
import { GLOSS_VERSION, inContext, quick, WATCH_MODEL } from "./annotate";
import { cached, cacheKey, spendStretch } from "./store";
import { LISTEN_MODEL, LISTEN_VERSION, listenToStretch } from "./transcribe";

/** What is said in one stretch of a video. */
export const hearStretch = (userId: string, videoId: string, stretch: number): Promise<RawLine[]> =>
  cached(cacheKey("heard", LISTEN_VERSION, LISTEN_MODEL, videoId, String(stretch)), async () => {
    await spendStretch(userId);
    return listenToStretch(videoId, stretch);
  });

/** Lines with meanings that fit each sentence. Times come from the request, so the same words at another moment still hit the cache. */
export async function explain(userId: string, raw: RawLine[]): Promise<WatchLine[]> {
  const texts = raw.map((l) => l.text);
  const explained = await cached(cacheKey("gloss", GLOSS_VERSION, WATCH_MODEL, ...texts), async () => {
    const lines = await quick(raw);
    if (!lines.some((l) => l.words.some((w) => w.base))) return lines;
    await spendStretch(userId);
    return inContext(lines);
  });
  return raw.map(({ start, end }, i) => ({ ...explained[i], start, end }));
}
