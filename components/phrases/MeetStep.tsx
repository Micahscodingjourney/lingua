"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { haptic } from "@/lib/native/haptics";
import type { Phrase, Tone } from "@/lib/phrases";
import type { Echo } from "@/lib/phrases/echoes";
import { confusable, isSaved } from "@/lib/phrases/mine";
import { asGuess, guessesFor } from "@/lib/phrases/rounds";
import { useProgress } from "@/lib/phrases/progress";
import { CheckIcon } from "./icons";
import { BackFace, Card, JapaneseFace, paperOf } from "./Karuta";
import { PhraseText, SoundLine } from "./PhraseText";
import { Scene } from "./Scene";
import { SpeakBox } from "./SpeakBox";
import { useVoice } from "./useVoice";
import { VoiceButtons } from "./VoiceButtons";

const TONE: Record<Tone, string> = { friends: "Say it with friends", polite: "Polite", anyone: "Say it to anyone" };

/** Who you can say it to. */
export const ToneTag = ({ tone, className = "" }: { tone: Tone; className?: string }) => <p className={`inline-block rounded-full bg-paper-2 px-2.5 py-1 text-xs font-semibold text-ink-soft ${className}`}>{TONE[tone]}</p>;

/** What a phrase means: the main sense, with any other under it. */
export function Meaning({ of }: { of: Pick<Phrase, "meaning"> }) {
  const [main, ...rest] = of.meaning.split("; ");
  return (
    <>
      {main}
      {rest.length > 0 && <span className="block pt-0.5 font-sans text-base font-medium text-ink-soft">or “{rest.join("; ")}”</span>}
    </>
  );
}

/** The phrase's card, dealt face down and turned over as the voice begins. */
function TurnedCard({ phrase }: { phrase: Phrase }) {
  const [turned, setTurned] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setTurned(true), 180);
    return () => clearTimeout(t);
  }, []);
  return (
    <span className="block w-[clamp(5rem,40svh-10rem,9.5rem)]">
      <Card front={<BackFace paper={paperOf(phrase)} />} back={<JapaneseFace phrase={phrase} />} flipped={turned} />
    </span>
  );
}

const rise = (order: number) => ({ initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.05 + order * 0.08, duration: 0.4, ease: [0.22, 1, 0.36, 1] as const } });

/**
 * First meeting with a phrase. The scene is in English and the phrase isn't:
 * the learner works out what it must mean, then sees how it's built, then says
 * it. Nothing here is graded.
 */
export function MeetStep({ phrase, echo, onDone }: { phrase: Phrase; echo: Echo | null; onDone: () => void }) {
  const voice = useVoice(phrase);
  const { play } = voice;
  const { prefs, saved } = useProgress();
  const [choices] = useState(() => guessesFor(phrase, confusable(phrase, saved)));
  const [picked, setPicked] = useState<string | null>(null);

  // Hear it as the card turns over, and once more when it means something.
  useEffect(() => {
    const t = setTimeout(() => void play(), picked ? 650 : 250);
    return () => clearTimeout(t);
  }, [play, picked]);

  const pick = (choice: string) => {
    setPicked(choice);
    haptic(choice === phrase.meaning ? "success" : "tick");
  };

  if (!picked) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="flex flex-1 flex-col items-center justify-center">
          <Scene scene={phrase.scene} className="flex flex-col items-center gap-4 text-center font-display text-[1.45rem] leading-[1.22] text-balance">
            <div className="flex flex-col items-center gap-3">
              <TurnedCard phrase={phrase} />
              <SoundLine id={phrase.id} words={phrase.words} lit={voice.lit} romaji={prefs.romaji} />
              <VoiceButtons romaji voice={voice} className="font-sans" />
            </div>
          </Scene>
        </div>
        <h2 className="mt-5 mb-3 text-[15px] font-semibold">What do you think it means?</h2>
        <div className="space-y-2.5">
          {choices.map((c, i) => (
            <motion.button
              key={c}
              type="button"
              {...rise(i)}
              whileTap={{ scale: 0.98 }}
              onClick={() => pick(c)}
              className="flex min-h-14 w-full items-center rounded-2xl border-2 border-rule bg-white px-4 py-2.5 text-left text-[17px] leading-snug font-medium shadow-[0_1px_0_var(--color-rule)] transition-[border-color,box-shadow] duration-200 hover:border-forest-300 hover:shadow-card"
            >
              {asGuess(c)}
            </motion.button>
          ))}
        </div>
      </div>
    );
  }

  const right = picked === phrase.meaning;
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center gap-4 pb-5 text-center">
        <motion.p {...rise(0)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${right ? "bg-forest-50 text-forest-700" : "bg-paper-2 text-ink-soft"}`}>
          {right ? (
            <>
              <CheckIcon size={16} /> You worked it out
            </>
          ) : (
            "Good guess. It means"
          )}
        </motion.p>
        <motion.h2 {...rise(1)} className="font-display text-[2rem] leading-tight text-balance">
          <Meaning of={phrase} />
        </motion.h2>
        <motion.div {...rise(2)} className="w-full rounded-3xl border border-rule bg-white px-4 pt-5 pb-4 shadow-card">
          <PhraseText words={phrase.words} gloss={phrase.words.length > 1} />
          {phrase.literal && (
            <p className="mt-3 text-sm text-ink-soft">
              Word for word: <span className="text-ink">“{phrase.literal}”</span>
            </p>
          )}
          <VoiceButtons voice={voice} className="mt-3" />
          {!isSaved(phrase.id) && <ToneTag tone={phrase.tone} className="mt-2" />}
        </motion.div>
        {phrase.note && (
          <motion.p {...rise(3)} className="max-w-sm text-[15px] leading-relaxed text-balance text-ink-soft">
            {phrase.note}
          </motion.p>
        )}
        {echo && (
          <motion.p {...rise(4)} className="rounded-2xl bg-paper-2 px-4 py-2 text-sm">
            You&apos;ve heard{" "}
            <span lang="ja" className="font-jp font-semibold">
              {echo.word}
            </span>{" "}
            before, in{" "}
            <span lang="ja" className="font-jp font-semibold">
              {echo.from.text}
            </span>
          </motion.p>
        )}
      </div>
      <motion.div {...rise(5)}>
        <SpeakBox target={phrase} voice={voice} others={[]} onDone={onDone} />
      </motion.div>
    </div>
  );
}
