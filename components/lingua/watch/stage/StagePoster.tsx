"use client";

import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { sceneTiming, type SceneId } from "@/lib/lingua/watch/scenes";
import { PLAYS } from "./plays";
import { Stage } from "./Stage";

/** The line a poster shows, and the one it plays up to while you point at it. */
const MOMENT: Record<SceneId, { line: number; at: number; until: number }> = {
  park: { line: 5, at: 0.6, until: 8 },
  konbini: { line: 12, at: 0.6, until: 14 },
  train: { line: 13, at: 0.6, until: 14 },
};

/** A scene's own theatre as its poster. The puppets breathe and blink, and play a little when you point at them. */
export default function StagePoster({ id }: { id: SceneId }) {
  const still = !!useReducedMotion();
  const box = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  const pointed = useRef<number | null>(null);

  const { line, at, until } = MOMENT[id];
  const { lines } = sceneTiming(id);
  const from = lines[line].start + (lines[line].end - lines[line].start) * at;
  const length = lines[until].end - from;
  const clock = useCallback(() => (pointed.current === null ? from : from + ((performance.now() - pointed.current) % length)), [from, length]);

  // A poster nobody can see has no reason to move.
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  return (
    <span
      ref={box}
      className="absolute inset-0"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse" && !still) pointed.current = performance.now();
      }}
      onPointerLeave={() => (pointed.current = null)}
    >
      <Stage id={id} play={PLAYS[id]} at={from} clock={seen ? clock : undefined} sign={false} />
    </span>
  );
}
