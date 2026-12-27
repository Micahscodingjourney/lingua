import type { SceneId } from "@/lib/lingua/watch/scenes";
import { konbini } from "./konbini";
import { park } from "./park";
import type { Play } from "./Stage";
import { train } from "./train";

export const PLAYS: Record<SceneId, Play> = { park, konbini, train };
