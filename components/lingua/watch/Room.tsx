"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

/** 1 takes away the line before, 2 to 4 make the letters smaller. */
const TIGHTEST = 4;

/**
 * Room for the line being said, which has to be seen whole. On a short screen
 * the line before it goes first, then the letters get smaller. While a line is
 * up they never grow back, unless the phone is turned, so nothing jumps under
 * the learner's eyes.
 *
 * What gives way says so in its classes: group-data-[tight=2]/room:…
 */
export function Room({ line, children }: { line: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  /** The line and the window the letters were last sized for. */
  const fitted = useRef("");

  const fit = useCallback(() => {
    const room = box.current;
    if (!room || !content.current) return;
    const now = `${line} ${window.innerWidth}x${window.innerHeight}`;
    const from = fitted.current === now ? Number(room.dataset.tight) : 0;
    fitted.current = now;
    for (let tight = from; tight <= TIGHTEST; tight++) {
      room.dataset.tight = String(tight);
      if (content.current.offsetHeight <= room.clientHeight) return;
    }
  }, [line]);

  // Before the browser paints, so a line is never seen at the wrong size.
  useLayoutEffect(fit);
  useEffect(() => {
    // A longer note or other buttons take some of the room.
    const observer = new ResizeObserver(fit);
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [fit]);

  return (
    <div ref={box} data-tight="0" className="group/room flex min-h-0 flex-1 flex-col justify-center-safe overflow-y-auto">
      <div ref={content} className="mx-auto w-full max-w-3xl px-5 py-1 text-center roomy:px-2">
        {children}
      </div>
    </div>
  );
}
