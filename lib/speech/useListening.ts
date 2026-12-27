"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isSpeechSupported, listenJapanese, type ListenOptions, type ListenResult, type Listening } from "./listen";

const never = () => () => {};

/** Whether this browser can listen. False while rendering on the server, then corrected on the client. */
export function useSpeechSupported(): boolean {
  return useSyncExternalStore(never, isSpeechSupported, () => false);
}

export type ListeningState = "idle" | "starting" | "listening";

/**
 * Listen for one phrase at a time from a component. `listen` resolves with the
 * final result; `interim` updates while the learner talks. Leaving the screen
 * lets go of the microphone.
 */
export function useListening() {
  const supported = useSpeechSupported();
  const [state, setState] = useState<ListeningState>("idle");
  const [interim, setInterim] = useState<string[]>([]);
  const session = useRef<Listening | null>(null);
  const mic = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => () => session.current?.abort(), []);

  const listen = useCallback(async (options: Omit<ListenOptions, "onStart" | "onInterim"> = {}): Promise<ListenResult> => {
    setInterim([]);
    setState("starting");
    const mine = listenJapanese({ ...options, onStart: () => setState("listening"), onInterim: setInterim });
    session.current = mine;
    mic.current = mine.released;
    const result = await mine.result;
    if (session.current === mine) {
      session.current = null;
      setState("idle");
    }
    return result;
  }, []);

  const stop = useCallback(() => session.current?.stop(), []);
  const abort = useCallback(() => session.current?.abort(), []);
  /** Resolves once the microphone is free, so a voice can play without being heard. */
  const micFree = useCallback(() => mic.current, []);

  return { supported, state, interim, listen, stop, abort, micFree };
}
