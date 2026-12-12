/**
 * Stroke data loader for Hanzi Writer.
 *
 * Source: hanzi-writer-data-youyin (MadLadSquad). Covers hiragana, katakana and
 * kanji in Hanzi Writer JSON. The repo is MIT, but its Japanese data comes
 * from AnimCJK (Arphic Public License / LGPL), so ship those licence texts on
 * the credits screen and keep the JSON files separate from app code.
 *
 * Files are self-hosted in /public/stroke-data/<codepoint hex>.json (with the upstream
 * LICENSE beside them) so tracing works offline in the PWA. Copy in new
 * characters as modules are added; there is no CDN fallback on purpose.
 */

export interface CharJson {
  strokes: string[];
  medians: number[][][];
  radStrokes?: number[];
}

const BASE = "/stroke-data";

/** あ → "3042.json". Code-point names keep URLs ASCII (same scheme as PR #1). */
export function strokeFileName(char: string): string {
  return `${char.codePointAt(0)!.toString(16)}.json`;
}

const cache = new Map<string, Promise<CharJson>>();

async function fetchJson(url: string): Promise<CharJson> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return (await res.json()) as CharJson;
}

export function loadStrokeData(char: string): Promise<CharJson> {
  let p = cache.get(char);
  if (!p) {
    p = fetchJson(`${BASE}/${strokeFileName(char)}`);
    p.catch(() => cache.delete(char));
    cache.set(char, p);
  }
  return p;
}

/** Hanzi Writer charDataLoader adapter. */
export function charDataLoader(
  char: string,
  onLoad: (data: CharJson) => void,
  onError: (err?: unknown) => void,
) {
  loadStrokeData(char).then(onLoad, onError);
}

/** Light haptic tick. Android Chrome supports this; iOS Safari ignores it. */
export function hapticTick(ms = 8) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(ms);
    } catch {
      /* ignore */
    }
  }
}
