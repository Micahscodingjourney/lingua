"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { Ask } from "@/lib/lingua/watch/theater";
import type { EarState } from "@/lib/lingua/watch/ear";
import { rubyParts } from "@/lib/lingua/watch/ruby";
import type { WatchWord } from "@/lib/lingua/watch/types";
import { AgainIcon, HintIcon, MicIcon, PauseIcon, PlayIcon, SpeakerIcon } from "./icons";
import { Key, RoundButton } from "./parts";

/** Both sets of controls take the same room, so nothing jumps when a blank opens or closes. */
const ROW = "flex min-h-24 items-start justify-center gap-5 short:min-h-21";
const TEXT_BUTTON = "min-h-10 short:min-h-8 px-3 text-sm font-medium text-[#a9bab0] underline-offset-4 hover:text-paper hover:underline focus-visible:outline-none focus-visible:underline";

/** Rings that spread while the microphone is open. */
function Rings() {
  return (
    <>
      {[0, 1].map((i) => (
        <motion.span key={i} aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-shu" animate={{ scale: [1, 1.42], opacity: [0.75, 0] }} transition={{ duration: 1.6, delay: i * 0.8, repeat: Infinity, ease: "easeOut" }} />
      ))}
    </>
  );
}

/** While the video plays: again, pause, and the whole line in English. */
export function PlayControls({ playing, peeking, canPeek, onAgain, onToggle, onPeek }: { playing: boolean; peeking: boolean; canPeek: boolean; onAgain: () => void; onToggle: () => void; onPeek: () => void }) {
  return (
    <div className={ROW}>
      <RoundButton label="Again" keys="R" onClick={onAgain}>
        <AgainIcon />
      </RoundButton>
      <motion.button type="button" whileTap={{ scale: 0.94 }} onClick={onToggle} aria-label={playing ? "Pause" : "Play"} className="grid h-[72px] w-[72px] place-items-center rounded-full bg-paper short:h-15 short:w-15 text-forest-900 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300 focus-visible:ring-offset-2 focus-visible:ring-offset-night">
        {playing ? <PauseIcon size={32} /> : <PlayIcon size={32} />}
      </motion.button>
      <RoundButton label="In English" keys="E" pressed={peeking} disabled={!canPeek} onClick={onPeek}>
        <span className="font-display text-[19px] leading-none">En</span>
      </RoundButton>
    </div>
  );
}

/** At a blank, speaking: hear it again, the microphone, a hint. */
export function SpeakControls({ ask, ear, onAgain, onMic, onHint, canHint }: { ask: Ask; ear: EarState; onAgain: () => void; onMic: () => void; onHint: () => void; canHint: boolean }) {
  const still = useReducedMotion();
  const live = ear.mic === "listening";
  const label = ask.replaying ? "Listen…" : live ? "Listening…" : ear.mic === "off" ? "Tap to speak" : "One moment…";
  return (
    <div className={ROW}>
      <RoundButton label={ask.replays > 0 ? "Slower" : "Hear it again"} keys="R" onClick={onAgain} disabled={ask.replaying}>
        <AgainIcon />
      </RoundButton>
      <div className="flex w-24 flex-col items-center gap-2">
        <motion.button
          type="button"
          onClick={onMic}
          whileTap={{ scale: 0.94 }}
          aria-label={live ? "Stop listening" : "Speak"}
          className={`relative grid h-[72px] w-[72px] place-items-center rounded-full text-white short:h-15 short:w-15 transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper focus-visible:ring-offset-2 focus-visible:ring-offset-night ${ask.replaying ? "bg-forest-500" : "bg-shu"} ${ear.mic === "starting" || ear.mic === "checking" ? "animate-pulse" : ""}`}
        >
          {live && !still && <Rings />}
          <span className="relative">{ask.replaying ? <SpeakerIcon size={32} /> : <MicIcon size={34} />}</span>
        </motion.button>
        <span className="text-[11.5px] leading-tight font-medium text-paper">
          {label}
          {ear.mic === "off" && !ask.replaying && <Key>Space</Key>}
        </span>
      </div>
      <RoundButton label="Hint" keys="H" onClick={onHint} disabled={!canHint}>
        <HintIcon />
      </RoundButton>
    </div>
  );
}

/** At a blank, without speaking: four words, one of them right. */
export function PickControls({ choices, wrong, onPick }: { choices: WatchWord[]; wrong: ReadonlySet<string>; onPick: (w: WatchWord) => void }) {
  return (
    <div role="group" aria-label="Which word was it?" className="mx-auto grid w-full max-w-md grid-cols-2 gap-2 sm:gap-2.5">
      {choices.map((w, i) => {
        const no = wrong.has(w.text);
        return (
          <motion.button
            key={w.text}
            type="button"
            lang="ja"
            disabled={no}
            onClick={() => onPick(w)}
            initial={{ opacity: 0, y: 10 }}
            animate={no ? { opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] } : { opacity: 1, y: 0 }}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.3, delay: no ? 0 : i * 0.04 }}
            className={`font-jp min-h-13 rounded-2xl border-2 px-3 pt-1.5 pb-1 text-xl leading-snug sm:min-h-15 short:min-h-11 short:text-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300 ${no ? "border-shu/60 bg-night-2 text-paper/40 line-through" : "border-transparent bg-[#fbf8f0] text-ink hover:border-forest-300"}`}
          >
            {rubyParts(w.text, w.reading).map((p, k) =>
              p.over ? (
                <ruby key={k}>
                  {p.text}
                  <rt className="text-[0.52em] text-ink-soft">{p.over}</rt>
                </ruby>
              ) : (
                <span key={k}>{p.text}</span>
              ),
            )}
          </motion.button>
        );
      })}
    </div>
  );
}

/** The quiet ways out of a blank. */
export function WaysOut({ onShow, onSkip, extra }: { onShow: () => void; onSkip: () => void; extra?: { label: string; onClick: () => void } }) {
  return (
    <div className="mt-2 flex justify-center gap-1 short:mt-0.5">
      <button type="button" onClick={onShow} className={TEXT_BUTTON}>
        Show me
      </button>
      {extra && (
        <button type="button" onClick={extra.onClick} className={TEXT_BUTTON}>
          {extra.label}
        </button>
      )}
      <button type="button" onClick={onSkip} className={TEXT_BUTTON}>
        Skip
      </button>
    </div>
  );
}

/** What just happened, in a few words. */
export function Note({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "good" | "gold" }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.p
        key={typeof children === "string" ? children : tone}
        role="status"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, transition: { duration: 0.1 } }}
        transition={{ duration: 0.22 }}
        className={`text-center text-[15px] leading-snug text-balance short:leading-tight ${tone === "good" ? "text-forest-300" : tone === "gold" ? "text-kin-light" : "text-[#c3d0c8]"}`}
      >
        {children}
      </motion.p>
    </AnimatePresence>
  );
}
