/**
 * Who stands where at any moment of a scene. Everything is a function of the
 * recording's time, so the paper theatre can pause, jump back and slow down
 * exactly as the voices do.
 */
import type { Actor, SceneScript, SceneTiming } from "@/lib/lingua/watch/scenes/types";

export type Pose = Record<string, number>;
export type Ease = "inOut" | "in" | "out" | "linear" | "back" | "bounce";

const EASE: Record<Ease, (p: number) => number> = {
  linear: (p) => p,
  in: (p) => p * p,
  out: (p) => 1 - (1 - p) ** 2,
  inOut: (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  // Goes a little too far and comes back.
  back: (p) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2,
  bounce: (p) => {
    if (p < 0.55) return (p / 0.55) ** 2;
    if (p < 0.85) return 1 - 0.16 * (1 - ((p - 0.7) / 0.15) ** 2);
    return 1 - 0.04 * (1 - ((p - 0.925) / 0.075) ** 2);
  },
};

interface Step {
  at: number;
  ms: number;
  from: number;
  to: number;
  ease: Ease;
}

export class Choreography {
  private tracks = new Map<string, Step[]>();

  constructor(
    /** Everyone's place before the first move. */
    readonly cast: Record<string, Pose>,
    private script: SceneScript,
    private timing: SceneTiming,
  ) {}

  /** When a line starts or ends, plus a little. */
  start = (line: string, plus = 0) => this.timing.lines[this.indexOf(line)].start + plus;
  end = (line: string, plus = 0) => this.timing.lines[this.indexOf(line)].end + plus;
  get over() {
    return this.timing.durationMs;
  }
  private indexOf(line: string) {
    const i = this.script.lines.findIndex((l) => l.id === line);
    if (i < 0) throw new Error(`No line called ${line}`);
    return i;
  }

  // ---------- directing ----------

  /** Moves have to be given in the order they happen, per thing that moves. */
  move(who: string, at: number, ms: number, to: Pose, ease: Ease = "inOut") {
    for (const [key, value] of Object.entries(to)) {
      const name = `${who}.${key}`;
      const track = this.tracks.get(name) ?? [];
      if (track.length && track[track.length - 1].at > at) throw new Error(`${name} moves at ${at}, before its last move`);
      track.push({ at, ms, from: this.value(who, key, at), to: value, ease });
      this.tracks.set(name, track);
    }
    return this;
  }
  /** Hops along on its stick. */
  walk(who: string, at: number, ms: number, x: number) {
    return this.move(who, at, 120, { hop: 1 }).move(who, at, ms, { x }, "inOut").move(who, at + ms - 160, 160, { hop: 0 });
  }
  /** Up and down again. */
  jump(who: string, at: number, ms: number, height: number) {
    const y = this.value(who, "y", at);
    return this.move(who, at, ms * 0.45, { y: y - height }, "out").move(who, at + ms * 0.45, ms * 0.55, { y }, "in").squash(who, at + ms);
  }
  /** Lands softly. */
  squash(who: string, at: number, deep = 0.82) {
    return this.move(who, at, 90, { squash: deep }, "out").move(who, at + 90, 320, { squash: 1 }, "back");
  }
  /** Rocks from side to side. */
  shake(who: string, at: number, times: number, degrees: number, each = 110) {
    for (let i = 0; i < times; i++) this.move(who, at + i * each, each, { tilt: i % 2 ? -degrees : degrees });
    return this.move(who, at + times * each, 160, { tilt: 0 });
  }
  bow(who: string, at: number, ms: number, degrees = 16) {
    return this.move(who, at, 260, { tilt: degrees }).move(who, at + ms, 320, { tilt: 0 });
  }
  /** Appears with a little bounce. */
  pop(who: string, at: number) {
    return this.move(who, at, 1, { show: 1 }).move(who, at, 380, { scale: 1 }, "back");
  }
  gone(who: string, at: number) {
    return this.move(who, at, 200, { scale: 0.01 }, "in").move(who, at + 200, 1, { show: 0 });
  }
  /** Through the air, in an arc. */
  toss(who: string, at: number, ms: number, to: { x: number; y: number; scale?: number }, arc = 90) {
    const top = Math.min(this.value(who, "y", at), to.y) - arc;
    const { y, ...rest } = to;
    return this.move(who, at, ms, rest, "linear").move(who, at, ms / 2, { y: top }, "out").move(who, at + ms / 2, ms / 2, { y }, "in");
  }
  /** One thing takes the place of another, such as a rice ball in the air and the same one in a hand. */
  swap(from: string, to: string, at: number) {
    return this.move(from, at, 1, { show: 0 }).move(to, at, 1, { show: 1 });
  }

  // ---------- asking ----------

  /** Everything that has a move. */
  moved = () => [...new Set([...this.tracks.keys()].map((k) => k.slice(0, k.lastIndexOf("."))))];

  private value(who: string, key: string, t: number, snap = false): number {
    const track = this.tracks.get(`${who}.${key}`);
    const rest = this.cast[who]?.[key] ?? REST[key] ?? 0;
    if (!track) return rest;
    let step: Step | undefined;
    for (const s of track) {
      if (s.at > t) break;
      step = s;
    }
    if (!step) return rest;
    const p = snap || step.ms <= 0 ? 1 : Math.min(1, (t - step.at) / step.ms);
    return step.from + (step.to - step.from) * EASE[step.ease](p);
  }
  /** `snap` leaves out the movement between two places, for people who asked for less of it. */
  pose(who: string, t: number, snap = false): Pose {
    const pose: Pose = {};
    for (const key of Object.keys(REST)) pose[key] = this.value(who, key, t, snap);
    return pose;
  }

  /** How far open someone's mouth is, 0 to 1: it opens on every beat of their lines. */
  mouth(who: Actor, t: number): number {
    const i = this.timing.lines.findIndex((l) => t >= l.start && t <= l.end);
    if (i < 0 || this.script.lines[i].who !== who) return 0;
    const { beats, end } = this.timing.lines[i];
    let n = beats.length - 1;
    while (n > 0 && beats[n] > t) n--;
    const length = Math.min((beats[n + 1] ?? end) - beats[n], 200);
    const p = (t - beats[n]) / length;
    return p < 0 || p > 1 ? 0 : Math.sin(Math.PI * p ** 0.7);
  }
}

/** What a pose is made of, and its value when nobody says otherwise. */
export const REST: Pose = {
  x: 0,
  y: 0,
  scale: 1,
  /** Stretches sideways only. */
  wide: 1,
  /** Degrees around the feet. */
  tilt: 0,
  /** Below 1 is flat and wide. */
  squash: 1,
  /** 1 while walking. */
  hop: 0,
  /** 0 hanging, 1 straight up. */
  left: 0,
  right: 0,
  /** 1 with both hands at the face. */
  cheeks: 0,
  /** -1 to the left, 1 to the right. */
  look: 0,
  /** 1 with eyes closed. */
  sleep: 0,
  show: 1,
  // Movements that never stop, for scenery: rocking in degrees, and px sideways and up.
  sway: 0,
  drift: 0,
  rumble: 0,
};
