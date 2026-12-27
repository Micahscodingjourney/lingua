"use client";

import { useSyncExternalStore } from "react";

let now = 0;

function subscribe(onChange: () => void) {
  const tick = () => {
    now = Date.now();
    onChange();
  };
  // Coming back to a screen, the time it last showed may be long gone. React looks again right after this.
  if (Date.now() - now > 30_000) now = Date.now();
  const timer = setInterval(tick, 30_000);
  document.addEventListener("visibilitychange", tick);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", tick);
  };
}

/** The time, to the half minute, for showing what's due. 0 while rendering on the server. */
export const useNow = (): number =>
  useSyncExternalStore(
    subscribe,
    () => (now ||= Date.now()),
    () => 0,
  );
