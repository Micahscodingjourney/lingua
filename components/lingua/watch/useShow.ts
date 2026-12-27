"use client";

import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { haptic } from "@/lib/native/haptics";
import { studiedWords } from "@/lib/lingua/watch/cards";
import { Show, type PlayerScreen, type ShowOptions } from "@/lib/lingua/watch/show";

interface Store<T> {
  getState: () => T;
  subscribe: (listener: () => void) => () => void;
}
export const useStore = <T,>(store: Store<T>): T => useSyncExternalStore(store.subscribe, store.getState, store.getState);

/** Opens a video once its box is on the page, keeps time while it plays, and saves on the way out. */
export function useShow(box: RefObject<HTMLElement | null>, id: string, makeScreen: (box: HTMLElement) => PlayerScreen, options: ShowOptions): Show | null {
  const [show, setShow] = useState<Show | null>(null);

  useEffect(() => {
    const mine = new Show(id, makeScreen(box.current!), {
      studying: studiedWords(),
      ...options,
      ear: { onRight: () => haptic("success"), onWrong: () => haptic("error") },
    });
    void mine.open();

    let frame = requestAnimationFrame(function tick() {
      mine.tick();
      frame = requestAnimationFrame(tick);
    });
    // Leaving the page or switching apps: hold the film and save.
    const leave = () => mine.away();
    const back = () => mine.back();
    const onVisibility = () => (document.visibilityState === "hidden" ? leave() : back());
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", leave);
    // The browser can bring a page back just as it was left.
    window.addEventListener("pageshow", back);
    // The show talks to the player outside React, so it can only be made here.
    setShow(mine);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", back);
      mine.close();
      setShow(null);
    };
    // One show per video. The options come from the page and don't change while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return show;
}
