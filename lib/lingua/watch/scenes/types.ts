/**
 * Lingua's own scenes: short plays in a paper puppet theatre, so there is
 * something to watch before you have a video of your own. The words are
 * written by hand, and the voices are recorded.
 */
import type { WatchWord } from "../types";

export type SceneId = "park" | "konbini" | "train";

/** あっちゃん, いっちゃん and the daruma, who works everywhere. */
export type Actor = "a" | "i" | "d";

export type SoundName =
  | "clappers"
  | "clap"
  | "steps"
  | "hop"
  | "up"
  | "down"
  | "thud"
  | "leaves"
  | "birds"
  | "doorbell"
  | "tummy"
  | "beep"
  | "ping"
  | "shiver"
  | "pop"
  | "announce"
  | "train"
  | "doors"
  | "waves"
  | "snore";

export interface SceneLine {
  id: string;
  who: Actor;
  /** Silence before the line, in ms: room for the puppets to act, and for the learner to answer the line before. */
  gap: number;
  words: WatchWord[];
  en: string;
}

/** A sound of the stage, placed next to a line. */
export interface SceneSound {
  name: SoundName;
  line: string;
  /** Counted from where the line starts or ends, in ms. Negative is before. */
  from: "start" | "end";
  at: number;
}

export interface SceneScript {
  id: SceneId;
  title: string;
  reading: string;
  english: string;
  /** What happens, without giving it away. */
  teaser: string;
  lines: SceneLine[];
  sounds: SceneSound[];
  /** Silence after the last line, for the curtain. */
  tail: number;
}

/** Where every line landed in the scene's recording, written by scripts/scenes/build-audio.mjs. */
export interface SceneTiming {
  durationMs: number;
  /** Start, end, and when each beat is spoken, in ms. One per line. */
  lines: { start: number; end: number; beats: number[] }[];
}
