"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { beatsAt, takesOf } from "@/lib/phrases/recordings";
import { playJapanese, stopVoice, unlockVoice, type PlaybackEnd } from "@/lib/speech";

export interface Voice {
  /** Beats spoken so far. Null while silent, and for phrases without a recording. */
  lit: number | null;
  playing: boolean;
  /** Resolves when the voice stops, with why. */
  play: (options?: { slow?: boolean }) => Promise<PlaybackEnd>;
  stop: () => void;
}

const SLOW = 0.7;

/** Half the phrases start with the woman, half with the man, the same way every visit. */
const firstTake = (id: string) => Array.from(id).reduce((n, c) => n + c.charCodeAt(0), 0) % 2;

/**
 * Say one phrase. Each play takes turns between its voices, since hearing
 * several people teaches the ear more than one voice many times; a slow replay
 * repeats the voice just heard.
 */
export function useVoice(line: { id: string; text: string; reading?: string }): Voice {
  const { id, text } = line;
  const takes = useMemo(() => takesOf(id), [id]);
  const turn = useRef({ id: "", next: 0 });
  /** Counts plays, so an old one ending can't clear the state of the one that replaced it. */
  const latest = useRef(0);
  const gone = useRef(false);
  const [state, setState] = useState<{ id: string; lit: number | null } | null>(null);

  const play = useCallback(
    async ({ slow = false }: { slow?: boolean } = {}): Promise<PlaybackEnd> => {
      // Asked to speak after its screen was left, for instance once the microphone let go.
      if (gone.current) return "stopped";
      const mine = ++latest.current;
      if (turn.current.id !== id) turn.current = { id, next: firstTake(id) };
      const heard = turn.current.next - 1;
      const take = takes[(slow && heard >= firstTake(id) ? heard : turn.current.next++) % (takes.length || 1)];
      let lit = -1;
      const playback = playJapanese({
        text,
        src: take?.src,
        rate: slow ? SLOW : 1,
        onTime: take
          ? (s) => {
              const n = beatsAt(take, s * 1000);
              if (n !== lit) setState({ id, lit: (lit = n) });
            }
          : undefined,
      });
      setState({ id, lit: take ? 0 : null });
      const end = await playback.done;
      if (latest.current === mine) setState(null);
      return end;
    },
    [id, text, takes],
  );

  const stop = useCallback(() => {
    stopVoice();
    setState(null);
  }, []);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      stopVoice();
    };
  }, [id]);

  const mine = state?.id === id ? state : null;
  return { lit: mine?.lit ?? null, playing: !!mine, play, stop };
}

/** For screens that lead to ones where the voice speaks first: the tap that goes there lets it. */
export function useVoiceUnlock() {
  useEffect(() => {
    document.addEventListener("click", unlockVoice, true);
    return () => document.removeEventListener("click", unlockVoice, true);
  }, []);
}

/** Fetch recordings ahead of time, so the next card speaks the moment it appears. */
export function warmUp(ids: string[]) {
  for (const id of ids) for (const t of takesOf(id)) void fetch(t.src).catch(() => {});
}
