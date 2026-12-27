"use client";

import { setPrefs, useProgress } from "@/lib/phrases/progress";
import type { Voice } from "./useVoice";
import { SpeakerIcon } from "./icons";

const PILL =
  "inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-[background-color,color,transform] duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500";

/** Hear it again, or hear it slowly. With `romaji`, also spell it in the alphabet, for learners new to kana. */
export function VoiceButtons({ voice, onReplay, romaji = false, className = "" }: { voice: Voice; onReplay?: () => void; romaji?: boolean; className?: string }) {
  const { prefs } = useProgress();
  const play = (slow: boolean) => {
    onReplay?.();
    void voice.play({ slow });
  };
  return (
    <div className={`flex items-center justify-center gap-1 ${className}`}>
      <button type="button" onClick={() => play(false)} className={`${PILL} ${voice.playing ? "bg-forest-700 text-white" : "bg-forest-50 text-forest-700 hover:bg-forest-100"}`}>
        <SpeakerIcon size={18} /> Hear it
      </button>
      <button type="button" onClick={() => play(true)} className={`${PILL} text-ink-soft hover:text-ink`}>
        Slower
      </button>
      {romaji && (
        <button type="button" aria-pressed={prefs.romaji} onClick={() => setPrefs({ romaji: !prefs.romaji })} className={`${PILL} ${prefs.romaji ? "text-forest-700 underline decoration-2 underline-offset-4" : "text-ink-soft hover:text-ink"}`}>
          Romaji
        </button>
      )}
    </div>
  );
}
