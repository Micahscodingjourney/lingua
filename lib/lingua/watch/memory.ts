/**
 * What this device remembers about watching: the shelf, the words, pasted
 * scripts and preferences. The server is the long-term copy. This one makes
 * screens open instantly, and is all there is when the server can't save.
 */
import { learnerTag } from "@/lib/learnerTag";
import type { ShelfVideo } from "./client";
import type { Ladder } from "./ladder";
import type { Unsent } from "./saver";
import type { Fix, Knows, Pace, RawLine, WordState } from "./types";

/** The tag comes last: that is how components/auth/ForgetPhone.tsx finds what belongs to a deleted account. */
const keyOf = (name: string) => `lingua:watch-${name}:${learnerTag()}`;
const MAX_SHELF = 30;
const MAX_WORDS = 2000;
/** Scripts are the big ones. A phone gives the whole site about 5 MB. */
const MAX_SCRIPTS = 8;

export interface Prefs {
  pace: Pace;
  /** Pick answers instead of saying them. */
  quiet: boolean;
  /** Which words get their reading written above them. */
  furigana: "unknown" | "all" | "none";
  /** Everyday words that need no English. Null until chosen: then it follows the learner's level in Lingua. */
  knows: Knows | null;
  /** Hints that were shown once and needn't be again. */
  coached: string[];
  /** They said they are 18 or older. Google's terms keep Gemini, which listens to videos for us, to adults. */
  adult: boolean;
}
export const DEFAULT_PREFS: Prefs = { pace: "join", quiet: false, furigana: "unknown", knows: null, coached: [], adult: false };

function read<T>(name: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(keyOf(name));
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(name: string, value: unknown): boolean {
  try {
    localStorage.setItem(keyOf(name), JSON.stringify(value));
    return true;
  } catch {
    // Private browsing or full storage. Watching goes on without a memory.
    return false;
  }
}

export const getPrefs = (): Prefs => ({ ...DEFAULT_PREFS, ...read<Partial<Prefs>>("prefs", {}) });
export const setPrefs = (patch: Partial<Prefs>): Prefs => {
  const next = { ...getPrefs(), ...patch };
  write("prefs", next);
  return next;
};

/** True the first time only. */
export function coachOnce(name: string): boolean {
  const { coached } = getPrefs();
  if (coached.includes(name)) return false;
  setPrefs({ coached: [...coached, name] });
  return true;
}

export const getLocalShelf = () => read<ShelfVideo[]>("shelf", []);
export function putOnShelf(id: string, patch: Partial<ShelfVideo>) {
  const shelf = getLocalShelf();
  const before = shelf.find((v) => v.id === id) ?? { id, title: "", channel: "", positionMs: 0, durationMs: null, finished: false, hasScript: false, updatedAt: "" };
  // An empty title from a slow lookup must not wipe a good one.
  const next = { ...before, ...patch, title: patch.title || before.title, channel: patch.channel || before.channel, updatedAt: new Date().toISOString() };
  write("shelf", [next, ...shelf.filter((v) => v.id !== id)].slice(0, MAX_SHELF));
}
export function takeOffShelf(id: string) {
  write("shelf", getLocalShelf().filter((v) => v.id !== id));
  dropScript(id);
  putFixes(id, []);
  putUnsent(id, null);
}

/**
 * Both copies of the shelf as one, the latest film first. The server knows the
 * place best, unless this device has one it couldn't send yet. Clocks don't
 * decide that, since two devices rarely agree on the time.
 */
export function mergeShelves(server: ShelfVideo[], local: ShelfVideo[], unsent: ReadonlySet<string> = new Set()): ShelfVideo[] {
  const all = new Map(server.map((v) => [v.id, v]));
  for (const v of local) {
    const other = all.get(v.id);
    if (!other) all.set(v.id, v);
    else {
      const [best, rest] = unsent.has(v.id) ? [v, other] : [other, v];
      all.set(v.id, {
        ...best,
        title: best.title || rest.title,
        channel: best.channel || rest.channel,
        durationMs: best.durationMs ?? rest.durationMs,
        hasScript: v.hasScript || other.hasScript,
        finished: v.finished || other.finished,
        updatedAt: v.updatedAt > other.updatedAt ? v.updatedAt : other.updatedAt,
      });
    }
  }
  return [...all.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** What each film still has to tell the server. A transcript is big and is on this device already, so it is only mentioned. */
type Kept = Omit<Unsent, "patch"> & { patch: Omit<Unsent["patch"], "script"> & { script?: true } };
const allUnsent = () => read<Record<string, Kept>>("unsent", {});
export const unsentIds = () => Object.keys(allUnsent());
export function getUnsent(id: string): Unsent | null {
  const kept = allUnsent()[id];
  if (!kept) return null;
  const { script, ...patch } = kept.patch;
  const lines = script && getScript(id);
  return { ...kept, patch: lines ? { ...patch, script: lines } : patch };
}
export function putUnsent(id: string, unsent: Unsent | null) {
  const all = allUnsent();
  if (!unsent && !all[id]) return;
  delete all[id];
  if (unsent) {
    const { script, ...patch } = unsent.patch;
    all[id] = { ...unsent, patch: script ? { ...patch, script: true } : patch };
  }
  write("unsent", all);
}

const scriptIds = () => read<string[]>("scripts", []);
export const getScript = (id: string) => read<RawLine[] | null>(`script.${id}`, null);
export function putScript(id: string, lines: RawLine[]) {
  const ids = [id, ...scriptIds().filter((x) => x !== id)];
  for (const old of ids.splice(MAX_SCRIPTS)) localStorage.removeItem(keyOf(`script.${old}`));
  // Make room by letting go of the oldest until this one fits.
  while (!write(`script.${id}`, lines) && ids.length > 1) localStorage.removeItem(keyOf(`script.${ids.pop()}`));
  write("scripts", ids);
}
function dropScript(id: string) {
  try {
    localStorage.removeItem(keyOf(`script.${id}`));
  } catch {}
  write("scripts", scriptIds().filter((x) => x !== id));
}

/** Newest first, as [video, corrections]. */
const allFixes = () => read<[string, Fix[]][]>("fixes", []);
export const getFixes = (id: string): Fix[] => allFixes().find(([v]) => v === id)?.[1] ?? [];
export const putFixes = (id: string, fixes: Fix[]) => {
  const others = allFixes().filter(([v]) => v !== id);
  write("fixes", (fixes.length ? [[id, fixes], ...others] : others).slice(0, MAX_SHELF));
};

export const getLocalWords = () => read<WordState[]>("words", []);
export function putWords(ladder: Ladder) {
  const words = new Map(getLocalWords().map((w) => [w.base, w]));
  // Most recently met last, so the oldest are let go first.
  for (const w of ladder.values()) {
    words.delete(w.base);
    words.set(w.base, w);
  }
  write("words", [...words.values()].slice(-MAX_WORDS));
}
