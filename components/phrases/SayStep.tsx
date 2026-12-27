"use client";

import { useState } from "react";
import type { Phrase } from "@/lib/phrases";
import { Card, EnglishFace, JapaneseFace } from "./Karuta";
import { Scene } from "./Scene";
import { SpeakBox, type Said } from "./SpeakBox";
import { useVoice } from "./useVoice";

/** Say a phrase from memory. The card shows its English side, and saying the Japanese turns it over. */
export function SayStep({ phrase, others, onDone }: { phrase: Phrase; others: Phrase[]; onDone: (said: Said) => void }) {
  const voice = useVoice(phrase);
  const [turned, setTurned] = useState(false);
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center pb-5">
        <Scene scene={phrase.scene} className="flex flex-col items-center gap-4 text-center text-[17px] leading-relaxed text-balance text-ink-soft">
          <span className="block w-[clamp(5.5rem,40svh-9.5rem,10.5rem)]">
            <Card front={<EnglishFace phrase={phrase} />} back={<JapaneseFace phrase={phrase} />} flipped={turned} />
          </span>
        </Scene>
      </div>
      <SpeakBox recall target={phrase} voice={voice} others={others} onShown={() => setTurned(true)} onDone={onDone} />
    </div>
  );
}
