"use client";

import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";
import { getScene, type Actor, type SceneId } from "@/lib/lingua/watch/scenes";
import type { Choreography, Pose } from "./choreography";
import { INK, KANA } from "./puppets";

/** A scene's drawing, and who moves when. */
export interface Play {
  plan: Choreography;
  Set: () => ReactNode;
}

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

type Parts = Map<string, SVGGraphicsElement>;

/** An arm from the shoulder to the hand. 0 hangs down, 1 is straight up. `cheeks` brings the hand to the face. */
function setArm(el: SVGGraphicsElement | undefined, side: -1 | 1, up: number, cheeks: number) {
  if (!el) return;
  const angle = lerp(118, 268, up) * (Math.PI / 180);
  const reach = lerp(74, 158, Math.sin((Math.min(1, up) * Math.PI) / 2));
  const [sx, sy] = [92 * side, -132];
  const [hx, hy] = [lerp(sx - side * Math.cos(angle) * reach, 74 * side, cheeks), lerp(sy + Math.sin(angle) * reach, -176, cheeks)];
  // The elbow points away from the body.
  const [ex, ey] = [lerp((sx + hx) / 2 + side * lerp(20, 40, up), 150 * side, cheeks), lerp((sy + hy) / 2 + 4, -128, cheeks)];
  const d = `M${sx} ${sy}Q${ex} ${ey} ${hx} ${hy}`;
  el.children[0].setAttribute("d", d);
  el.children[1].setAttribute("d", d);
  el.children[2].setAttribute("cx", String(hx));
  el.children[2].setAttribute("cy", String(hy));
}

function place(el: SVGGraphicsElement | undefined, { x, y, tilt, scale, wide, squash, show }: Pose) {
  if (!el) return;
  const hidden = show <= 0.01;
  el.style.display = hidden ? "none" : "";
  if (hidden) return;
  el.style.opacity = show >= 1 ? "" : String(show);
  el.setAttribute("transform", `translate(${x} ${y}) rotate(${tilt}) scale(${scale * wide * (1 + (1 - squash) * 0.5)} ${scale * squash})`);
}
const showIf = (el: SVGGraphicsElement | undefined, on: boolean) => el && (el.style.display = on ? "" : "none");

const ACTORS = ["a", "i", "d", "dog"] as const;
/** Milliseconds for one hop while walking. */
const HOP = 230;

/**
 * Draws the scene as it is at `t`. `alive` is a clock that never stops: it
 * keeps the puppets breathing and blinking while the film waits for you.
 */
function draw(parts: Parts, plan: Choreography, t: number, alive: number, still: boolean) {
  let phase = 0;
  for (const name of Object.keys(plan.cast)) {
    const el = parts.get(name);
    const pose = plan.pose(name, t, still);
    const n = (ACTORS as readonly string[]).indexOf(name);
    if (n < 0) {
      if (!still) {
        phase += 1.9;
        pose.tilt += Math.sin(alive / 480 + phase) * pose.sway;
        pose.x += Math.sin(alive / 1300 + phase) * pose.drift;
        pose.y -= Math.abs(Math.sin(alive / 210)) * pose.rumble;
      }
      place(el, pose);
      continue;
    }

    const talk = name === "dog" ? 0 : plan.mouth(name as Actor, t);
    const beat = (Math.PI * t) / HOP + n;
    const breath = still ? 0 : Math.sin(alive / 560 + n * 1.7);
    place(el, { ...pose, tilt: 0, squash: 1, y: pose.y - pose.hop * Math.abs(Math.sin(beat)) * 26 - talk * 5 });
    place(parts.get(`${name}-body`), { ...pose, x: 0, y: 0, scale: 1, show: 1, tilt: pose.tilt + pose.hop * Math.sin(beat) * 6 + talk * (n % 2 ? 1.6 : -1.6), squash: pose.squash + breath * 0.012 });
    setArm(parts.get(`${name}-left`), -1, pose.left, pose.cheeks);
    setArm(parts.get(`${name}-right`), 1, pose.right, pose.cheeks);

    parts.get(`${name}-face`)?.setAttribute("transform", `translate(${pose.look * 17} 0)`);
    // Everyone blinks now and then, never together.
    const blink = !still && (alive + n * 1370) % (3900 + n * 700) < 130;
    const shut = pose.sleep > 0.5 || blink;
    showIf(parts.get(`${name}-eyes`), !shut);
    showIf(parts.get(`${name}-lids`), shut);
    const open = name === "dog" ? pose.right : talk;
    showIf(parts.get(`${name}-smile`), open < 0.12);
    const mouth = parts.get(`${name}-mouth`);
    showIf(mouth, open >= 0.12);
    if (name === "dog") {
      parts.get("dog-tail")?.setAttribute("transform", `rotate(${(still ? 0 : Math.sin(alive / 85)) * 13 * (0.35 + pose.left)} 84 -102)`);
    } else mouth?.setAttribute("transform", `translate(0 ${name === "d" ? -118 : -186}) scale(${lerp(0.8, 1.05, open)} ${lerp(0.3, 1.1, open)}) translate(0 ${name === "d" ? 118 : 186})`);
  }
}

/** The paper theatre, showing one moment of a scene. It follows `clock`, or stands still at `at` for a poster. */
export function Stage({ id, play, clock, at = 0, sign = true }: { id: SceneId; play: Play; clock?: () => number; at?: number; sign?: boolean }) {
  const still = !!useReducedMotion();
  const svg = useRef<SVGSVGElement>(null);
  const { title, english } = getScene(id);
  const { plan, Set } = play;

  useEffect(() => {
    const parts: Parts = new Map([...svg.current!.querySelectorAll<SVGGraphicsElement>("[data-part]")].map((el) => [el.dataset.part!, el]));
    if (!clock) return draw(parts, plan, at, 900, true);
    let frame = requestAnimationFrame(function next(now) {
      draw(parts, plan, clock(), now, still);
      frame = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [plan, clock, at, still]);

  return (
    <svg ref={svg} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Paper theatre: ${english}`} className="absolute inset-0 h-full w-full">
      <Set />
      <Curtains />
      {sign && (
        <>
          <Sign name="opening" big={title} small={english} />
          <Sign name="closing" big="おしまい" small="The end" />
        </>
      )}
      <Frame />
    </svg>
  );
}

// ---------- the theatre itself ----------

const FOLDS = [0, 1, 2, 3, 4, 5, 6];

/** Two halves of heavy cloth. They bunch up at the sides as they open. */
function Curtains() {
  const half = (
    <g>
      <rect width="812" height="900" fill="#7c3022" />
      {FOLDS.map((i) => (
        <g key={i}>
          <path d={`M${i * 116 + 58} 0C${i * 116 + 50} 300 ${i * 116 + 70} 600 ${i * 116 + 58} 900H${i * 116 + 112}V0Z`} fill="#521d13" opacity="0.55" />
          <path d={`M${i * 116 + 20} 0C${i * 116 + 30} 300 ${i * 116 + 12} 600 ${i * 116 + 22} 900H${i * 116 + 40}C${i * 116 + 34} 600 ${i * 116 + 46} 300 ${i * 116 + 38} 0Z`} fill="#a84733" opacity="0.7" />
        </g>
      ))}
      <rect y="838" width="812" height="18" fill="#e3c581" />
      <path d="M0 856h812v22H0Z" fill="#b8913a" />
    </g>
  );
  return (
    <>
      <g data-part="curtainL">{half}</g>
      <g data-part="curtainR">
        <g transform="scale(-1 1)">{half}</g>
      </g>
      {/* The pelmet, always there. */}
      <path d={`M0 0H1600V64${Array.from({ length: 10 }, (_, i) => `Q${1600 - i * 160 - 80} 128 ${1600 - i * 160 - 160} 64`).join("")}Z`} fill="#521d13" />
      <path d={`M0 0H1600V48${Array.from({ length: 10 }, (_, i) => `Q${1600 - i * 160 - 80} 108 ${1600 - i * 160 - 160} 48`).join("")}Z`} fill="#8f3a29" />
      <path d={`M1600 48${Array.from({ length: 10 }, (_, i) => `Q${1600 - i * 160 - 80} 108 ${1600 - i * 160 - 160} 48`).join("")}`} stroke="#e3c581" strokeWidth="7" fill="none" />
    </>
  );
}

/** A paper sign on two strings, let down from above. */
function Sign({ name, big, small }: { name: string; big: string; small: string }) {
  const size = big.length <= 2 ? 170 : big.length === 3 ? 150 : 118;
  return (
    <g data-part={name}>
      <path d="M620 -900V262M980 -900V262" stroke="#e3c581" strokeWidth="6" />
      <rect x="508" y="262" width="600" height="372" rx="18" fill="#0b1811" opacity="0.35" />
      <rect x="500" y="250" width="600" height="372" rx="18" fill="#fbf3df" />
      <rect x="518" y="268" width="564" height="336" rx="10" fill="none" stroke="#c8553d" strokeWidth="6" />
      <text x="800" y={big.length > 3 ? 452 : 474} textAnchor="middle" fontSize={size} fill={INK} style={KANA}>
        {big}
      </text>
      <text x="800" y="564" textAnchor="middle" fontSize="46" fill="#55605a" style={{ fontFamily: "var(--font-dm-serif), serif" }}>
        {small}
      </text>
    </g>
  );
}

const Frame = () => (
  <g fill="none">
    <rect x="13" y="13" width="1574" height="874" stroke="#4a2d1f" strokeWidth="30" />
    <rect x="26" y="26" width="1548" height="848" stroke="#8a5a3a" strokeWidth="5" />
    <rect x="3" y="3" width="1594" height="894" stroke="#2e1a11" strokeWidth="8" />
  </g>
);

// ---------- directing the theatre ----------

/** The curtain, the signs and when they move. `up` is when the first curtain opens. */
export function curtains(plan: Choreography, up: number) {
  plan
    .move("opening", up - 450, 520, { y: -760 }, "in")
    .move("curtainL", up, 1500, { wide: 0.09 })
    .move("curtainR", up, 1500, { wide: 0.09 })
    .move("curtainL", plan.over - 1900, 1300, { wide: 1 })
    .move("curtainR", plan.over - 1900, 1300, { wide: 1 })
    .move("closing", plan.over - 800, 620, { y: 0 }, "back");
}
/** What is on every stage. */
export const THEATRE: Record<string, Pose> = { opening: {}, closing: { y: -760 }, curtainL: {}, curtainR: { x: 1600 } };

/** Moves the view of a set: `cx,cy` comes to the middle, `s` times as large, and never past the set's edges. */
export function look(plan: Choreography, set: string, at: number, ms: number, cx: number, cy: number, s: number) {
  const keep = (v: number, size: number) => Math.min(0, Math.max(size * (1 - s), size / 2 - s * v));
  return plan.move(set, at, ms, { x: keep(cx, 1600), y: keep(cy, 900), scale: s });
}
