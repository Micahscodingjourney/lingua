/** Read a YouTube video id out of whatever the learner pasted or shared. */

export interface YouTubeRef {
  id: string;
  /** From the link's t= or start=, in milliseconds. */
  startMs: number;
}

const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);
/** Paths that carry the id as their second part: /shorts/ID, /embed/ID, /live/ID, /v/ID. */
const ID_PATHS = new Set(["shorts", "embed", "live", "v"]);

export const isYouTubeId = (s: string) => ID.test(s);

/** "90", "90s", "1m30s" or "1h2m3s" in milliseconds. */
export function parseStart(t: string | null): number {
  if (!t) return 0;
  if (/^\d+s?$/.test(t)) return parseInt(t, 10) * 1000;
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t);
  if (!m) return 0;
  const [, h, min, s] = m;
  return ((Number(h) || 0) * 3600 + (Number(min) || 0) * 60 + (Number(s) || 0)) * 1000;
}

/**
 * Accepts a link in any of YouTube's forms, a bare id, or text around a link
 * (the YouTube app shares "Title https://youtu.be/...?si=...").
 */
export function parseYouTubeLink(input: string): YouTubeRef | null {
  const text = input.trim();
  if (isYouTubeId(text)) return { id: text, startMs: 0 };
  const candidates = text.match(/(?<![\w.-])(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtube(?:-nocookie)?\.com|youtu\.be)\/[^\s<>"'、。）)]*/gi) ?? [];
  for (const c of candidates) {
    let url: URL;
    try {
      url = new URL(/^https?:/i.test(c) ? c : `https://${c}`);
    } catch {
      continue;
    }
    const host = url.hostname.toLowerCase();
    const parts = url.pathname.split("/").filter(Boolean);
    let id: string | null = null;
    if (host === "youtu.be") id = parts[0] ?? null;
    else if (HOSTS.has(host)) id = parts[0] === "watch" ? url.searchParams.get("v") : ID_PATHS.has(parts[0]) ? (parts[1] ?? null) : null;
    if (id && isYouTubeId(id)) return { id, startMs: parseStart(url.searchParams.get("t") ?? url.searchParams.get("start")) };
  }
  return null;
}

/** 320 x 180, always present, no black bars. */
export const thumbnailUrl = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
export const videoUrl = (id: string, atMs = 0) => `https://www.youtube.com/watch?v=${id}${atMs >= 1000 ? `&t=${Math.floor(atMs / 1000)}s` : ""}`;
