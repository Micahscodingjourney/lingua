/**
 * Recordings of the decks: where each file is, when each beat is spoken and
 * where the pitch drops. Made by scripts/phrases/record.py.
 */
import data from "./recordings.json";

/** One person saying it. */
export interface Take {
  src: string;
  /** Length in milliseconds. */
  ms: number;
  /** When each beat of the reading starts, in milliseconds. */
  at: number[];
}

interface Entry {
  pitch: [beats: number, drop: number][];
  f?: { voice: number; ms: number; at: number[] };
  m?: { voice: number; ms: number; at: number[] };
}

const entries = data as unknown as Record<string, Entry | undefined>;
/** Bump together with VERSION in record.py: phones keep these files for a year. */
const FOLDER = "/audio/phrases/v1";

/** Every recording of a phrase or conversation line. Empty for phrases a learner saved. */
export function takesOf(id: string): Take[] {
  const e = entries[id];
  if (!e) return [];
  return (["f", "m"] as const).flatMap((k) => (e[k] ? [{ src: `${FOLDER}/${id}.${k}.mp3`, ms: e[k].ms, at: e[k].at }] : []));
}

export interface PitchBeat {
  high: boolean;
  /** The voice falls right after this beat. */
  drop: boolean;
}

/**
 * Tokyo pitch, one entry per beat. A stretch starts low and steps up unless
 * its first beat carries the accent; after the accented beat it stays low.
 */
export function pitchOf(id: string): PitchBeat[] {
  return (entries[id]?.pitch ?? []).flatMap(([beats, drop]) =>
    Array.from({ length: beats }, (_, i) => ({
      high: drop === 1 ? i === 0 : i > 0 && i < drop,
      drop: i === drop - 1 && drop < beats,
    })),
  );
}

/** How many beats have been spoken `ms` into a take. */
export function beatsAt(take: Pick<Take, "at">, ms: number): number {
  let n = 0;
  while (n < take.at.length && take.at[n] <= ms) n++;
  return n;
}
