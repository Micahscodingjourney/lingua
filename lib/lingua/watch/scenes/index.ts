import type { WatchLine } from "../types";
import { SCRIPTS } from "./scripts";
import timing from "./timing.json";
import type { SceneId, SceneScript, SceneTiming } from "./types";

export type { Actor, SceneId, SceneScript, SceneTiming } from "./types";

/** In the order they are offered. */
export const SCENE_IDS: SceneId[] = ["park", "konbini", "train"];
export const isSceneId = (id: string): id is SceneId => (SCENE_IDS as string[]).includes(id);
export const sceneTiming = (id: SceneId): SceneTiming => (timing as Record<SceneId, SceneTiming>)[id];

export interface Scene extends SceneScript {
  audio: string;
  durationMs: number;
  /** The script in the shape every film has. */
  film: WatchLine[];
  next: SceneId | null;
}

export function getScene(id: SceneId): Scene {
  const script = SCRIPTS[id];
  const { durationMs, lines } = sceneTiming(id);
  return {
    ...script,
    // The folder carries a version, so a phone can keep the file for good.
    audio: `/audio/scenes/v1/${id}.mp3`,
    durationMs,
    film: script.lines.map((l, i) => ({ start: lines[i].start, end: lines[i].end, words: l.words, en: l.en })),
    next: SCENE_IDS[SCENE_IDS.indexOf(id) + 1] ?? null,
  };
}
