/** Calls from the player to Lingua's server. Errors carry the server's code, so screens can say what to do next. */
import type { WordEvent } from "./ladder";
import type { Fix, Knows, RawLine, WatchLine, WordState } from "./types";

export class WatchError extends Error {
  constructor(
    /** The server's error code, or "offline". */
    public code: string,
    public status = 0,
  ) {
    super(code);
  }
}

async function call<T>(path: string, init?: { method?: string; body?: unknown; keepalive?: boolean }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init?.method ?? "GET",
      ...(init?.body !== undefined ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(init.body) } : {}),
      keepalive: init?.keepalive,
    });
  } catch {
    throw new WatchError("offline");
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !json) throw new WatchError(json?.error ?? "internal_error", res.status);
  return json;
}

export interface ShelfVideo {
  id: string;
  title: string;
  channel: string;
  positionMs: number;
  durationMs: number | null;
  finished: boolean;
  hasScript: boolean;
  updatedAt: string;
}

export interface Moment {
  base: string;
  event: WordEvent;
  reading?: string;
  meaning?: string;
  atMs?: number;
}

/** Moments that travel together. The server counts each batch once, by its id, however often it arrives. */
export interface Batch {
  id: string;
  moments: Moment[];
}

export interface SaveBody {
  title?: string;
  channel?: string;
  positionMs?: number;
  durationMs?: number;
  nudgeMs?: number;
  finished?: boolean;
  script?: RawLine[] | null;
  fixes?: Fix[];
  batches?: Batch[];
}

export const getShelf = () => call<{ videos: ShelfVideo[]; canListen: boolean }>("/api/watch");
export const lookUp = (link: string) => call<{ id: string; startMs: number; title: string; channel: string }>("/api/watch", { method: "POST", body: { link } });
export const openVideo = (id: string) => call<{ video: (ShelfVideo & { nudgeMs: number; script: RawLine[] | null; fixes: Fix[] }) | null; words: WordState[]; canListen: boolean; knows: Knows }>(`/api/watch/${id}`);
export const saveVideo = (id: string, body: SaveBody, keepalive = false) => call<{ saved: boolean; xp: number }>(`/api/watch/${id}`, { method: "PUT", body, keepalive });
export const removeVideo = (id: string) => call<{ ok: boolean }>(`/api/watch/${id}`, { method: "DELETE" });

export const annotateQuick = (lines: RawLine[]) => call<{ lines: WatchLine[] }>("/api/watch/lines", { method: "POST", body: { depth: "quick", lines } }).then((r) => r.lines);
export const annotateFull = (lines: RawLine[]) => call<{ lines: WatchLine[] }>("/api/watch/lines", { method: "POST", body: { depth: "full", lines } }).then((r) => r.lines);
export const listen = (id: string, stretch: number) => call<{ lines: WatchLine[] }>(`/api/watch/${id}/listen`, { method: "POST", body: { stretch } }).then((r) => r.lines);
export const toKana = (texts: string[]) => call<{ kana: string[] }>("/api/speech/kana", { method: "POST", body: { texts } }).then((r) => r.kana);
