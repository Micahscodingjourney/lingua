"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/lingua/ui";
import { haptic } from "@/lib/native/haptics";
import type { Phrase, PhraseWord } from "@/lib/phrases";
import { setPrefs, useProgress } from "@/lib/phrases/progress";
import { matchSpoken, useListening, type SpokenMatch } from "@/lib/speech";
import { MicIcon } from "./icons";
import { SoundLine } from "./PhraseText";
import { TileBuilder } from "./TileBuilder";
import type { Voice } from "./useVoice";

/** How a phrase went when it was the learner's turn to say it. */
export interface Said {
  correct: boolean;
  /** Took a hint, several tries or tiles. */
  helped: boolean;
}

export interface SpeakTarget {
  id: string;
  text: string;
  reading: string;
  words: PhraseWord[];
  accept: string[];
}

/** Why the microphone is no use right now. The learner says it anyway and judges for themselves. */
type NoMic = "unsupported" | "denied" | "network" | "deaf";
const NO_MIC: Record<NoMic, string> = {
  unsupported: "This browser can't listen, so you be the judge.",
  denied: "The microphone is off for Lingua, so you be the judge.",
  network: "Can't reach the speech service, so you be the judge.",
  deaf: "Nothing is reaching us from your microphone, so you be the judge.",
};

/** Turns in a row that heard nothing, counted across phrases. After two we stop asking for this visit. */
let silentTurns = 0;
const isDeaf = () => silentTurns >= 2;
const heardNothing = () => void silentTurns++;
const heardSomething = () => void (silentTurns = 0);

/** Ask the server to read kanji the recogniser wrote and we couldn't. Best effort: no answer means no change. */
async function readKana(texts: string[]): Promise<string[]> {
  try {
    const res = await fetch("/api/speech/kana", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ texts: texts.slice(0, 10).map((t) => t.slice(0, 200)) }),
      signal: AbortSignal.timeout(2500),
    });
    return res.ok ? (((await res.json()) as { kana?: string[] }).kana ?? []) : [];
  } catch {
    return [];
  }
}

function MicButton({ live, onClick, label }: { live: boolean; onClick: () => void; label: string }) {
  const still = useReducedMotion();
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className={`relative grid h-20 w-20 place-items-center rounded-full text-white transition-[background-color,transform] duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-4 focus-visible:ring-offset-paper ${
          live ? "bg-shu" : "bg-forest-700 shadow-[0_12px_24px_-12px_rgb(18_48_31/0.8)] hover:bg-forest-900"
        }`}
      >
        {live &&
          !still &&
          [0, 0.7].map((delay) => (
            <motion.span key={delay} aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-shu" initial={{ scale: 1, opacity: 0.6 }} animate={{ scale: 1.7, opacity: 0 }} transition={{ duration: 1.4, delay, repeat: Infinity, ease: "easeOut" }} />
          ))}
        <MicIcon />
      </button>
      <span aria-hidden="true" className="text-sm font-semibold text-ink-soft">
        {label}
      </span>
    </div>
  );
}

function Link({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 px-3 text-sm font-medium text-ink-soft underline-offset-4 hover:text-ink hover:underline">
      {children}
    </button>
  );
}

const Fade = ({ id, children, className = "" }: { id: string; children: ReactNode; className?: string }) => (
  <motion.p key={id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={className}>
    {children}
  </motion.p>
);

/**
 * The learner's turn to say a phrase. Kana ink in as they're heard; anything
 * missed turns red and the voice says it again.
 *
 * With `recall` the phrase stays hidden until it's said, and hints are on hand.
 * Without it, the learner is repeating a phrase they can see, and can skip.
 *
 * A machine that mishears is never the learner's fault: only they can call a
 * phrase wrong, by asking to be shown it.
 */
export function SpeakBox({ target, voice, recall = false, others, onShown, onDone }: { target: SpeakTarget; voice: Voice; recall?: boolean; others: Phrase[]; onShown?: () => void; onDone: (said: Said) => void }) {
  const { prefs } = useProgress();
  const { supported, state, interim, listen, stop, abort, micFree } = useListening();
  const [result, setResult] = useState<SpokenMatch | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [hint, setHint] = useState(0);
  const [trouble, setTrouble] = useState<NoMic | null>(() => (isDeaf() ? "deaf" : null));
  /** The turn is over, and how it went. */
  const [said, setSaid] = useState<Said | null>(null);
  /** The phrase is showing and the learner is deciding how they did. */
  const [judging, setJudging] = useState(false);
  const attempt = useRef(0);

  const live = state !== "idle";
  const inking = useMemo(() => (live && interim.length ? matchSpoken(target, interim) : null), [live, interim, target]);
  const noMic: NoMic | null = supported ? trouble : "unsupported";
  const tiles = recall && prefs.quiet && !said;
  const close = result?.verdict === "close";
  const helped = recall && (tries > 0 || hint > 0);

  /** Let them hear it once the microphone can't, unless they've started another try. */
  const playPhrase = async () => {
    const now = attempt.current;
    await micFree();
    if (attempt.current === now) void voice.play();
  };

  const reveal = (outcome: Said | null) => {
    if (outcome) setSaid(outcome);
    else setJudging(true);
    onShown?.();
    void playPhrase();
  };

  const speak = async () => {
    if (live) return stop();
    attempt.current += 1;
    voice.stop();
    haptic("tick");
    setResult(null);
    setNotice(null);
    const r = await listen({ expect: [target.text, ...target.accept], until: (heard) => matchSpoken(target, heard).score === 1 });
    if (!r.ok) {
      if (r.error === "aborted") return;
      if (r.error !== "no-speech") return setTrouble(r.error);
      heardNothing();
      return isDeaf() ? setTrouble("deaf") : setNotice("Didn't catch that. Try again, a little louder.");
    }
    heardSomething();
    let m = matchSpoken(target, r.alternatives);
    if (m.unread && m.verdict !== "match") m = matchSpoken(target, r.alternatives, await readKana(r.alternatives));
    setResult(m);
    if (m.verdict === "match") {
      haptic("success");
      return reveal({ correct: true, helped });
    }
    haptic("error");
    setTries((n) => n + 1);
    // Close enough to have the phrase in mind: let them hear what was off.
    if (m.verdict === "close" || !recall) void playPhrase();
  };

  const giveUp = () => {
    abort();
    reveal({ correct: false, helped: true });
  };

  const message = () => {
    if (said)
      return said.correct ? (
        <motion.p key="yes" initial={{ scale: 1.5, rotate: -10, opacity: 0 }} animate={{ scale: 1, rotate: -4, opacity: 1 }} transition={{ type: "spring", stiffness: 380, damping: 18 }} className="inline-flex items-center gap-2 rounded-xl border-2 border-forest-300 bg-forest-50 px-3 py-1 text-forest-700">
          <span lang="ja" className="font-jp text-lg leading-none font-semibold">
            お見事
          </span>
          <span className="text-sm font-semibold">{said.helped ? "Got there" : "Spot on"}</span>
        </motion.p>
      ) : (
        <Fade id="no" className="text-ink-soft">
          You&apos;ll get another go at it.
        </Fade>
      );
    if (judging) return <Fade id="judging">Did you have it?</Fade>;
    if (live || tiles) return null;
    if (noMic) return <Fade id={noMic} className="max-w-xs text-ink-soft">{NO_MIC[noMic]}</Fade>;
    if (notice) return <Fade id="notice" className="max-w-xs text-ink-soft">{notice}</Fade>;
    if (close) return <Fade id="close">So close. Listen for the red part.</Fade>;
    if (result)
      return (
        <Fade id="miss">
          That sounded like{" "}
          <span lang="ja" className="font-jp font-semibold">
            {(result.heardKana ?? result.heard).slice(0, 24)}
          </span>
        </Fade>
      );
    return null;
  };

  const controls = () => {
    if (said)
      return (
        <Button className="w-full" onClick={() => onDone(said)}>
          Next
        </Button>
      );
    if (judging)
      return (
        <div className="grid w-full grid-cols-2 gap-3">
          <Button variant="ghost" onClick={() => onDone({ correct: false, helped: true })}>
            Not yet
          </Button>
          <Button onClick={() => onDone({ correct: true, helped })}>I had it</Button>
        </div>
      );
    if (tiles)
      return (
        <div className="w-full">
          <TileBuilder phrase={target} others={others} onBuilt={() => reveal({ correct: true, helped: true })} />
          <div className="mt-4 flex justify-center">
            <Link onClick={giveUp}>Show me</Link>
            <Link onClick={() => setPrefs({ quiet: false })}>I can talk now</Link>
          </div>
        </div>
      );
    if (noMic)
      return (
        <>
          <Button className="w-full" onClick={() => (recall ? reveal(null) : onDone({ correct: false, helped: false }))}>
            {recall ? "I've said it. Turn the card" : "I've said it. Next"}
          </Button>
          <div className="flex justify-center">
            {recall && <Link onClick={() => setPrefs({ quiet: true })}>Can&apos;t talk now</Link>}
            {supported && (
              <Link
                onClick={() => {
                  heardSomething();
                  setTrouble(null);
                }}
              >
                Try the microphone
              </Link>
            )}
          </div>
        </>
      );
    if (!recall && prefs.quiet)
      return (
        <Button className="w-full" onClick={() => onDone({ correct: false, helped: false })}>
          Next
        </Button>
      );
    return (
      <>
        <MicButton live={live} onClick={speak} label={live ? (state === "starting" ? "Getting ready" : "Listening. Tap when done") : tries ? "Try again" : "Tap and say it"} />
        <div className="flex min-h-11 flex-wrap justify-center">
          {live ? null : recall ? (
            <>
              {!close && hint < 2 && <Link onClick={() => setHint(hint + 1)}>{hint ? "One more kana" : "Hint"}</Link>}
              <Link onClick={giveUp}>Show me</Link>
              {result ? <Link onClick={() => reveal({ correct: true, helped: hint > 0 || tries > 1 })}>I said it right</Link> : <Link onClick={() => setPrefs({ quiet: true })}>Can&apos;t talk now</Link>}
            </>
          ) : (
            <Link onClick={() => onDone({ correct: false, helped: false })}>{result ? "Move on" : "Skip"}</Link>
          )}
        </div>
      </>
    );
  };

  const over = !!said || judging;
  const units = said?.correct && result?.verdict === "match" ? result.units : over ? undefined : (inking?.units ?? (close || !recall ? result?.units : undefined));

  return (
    <div className="flex flex-col items-center gap-4">
      {!tiles && <SoundLine id={target.id} words={target.words} lit={voice.lit} heard={units} judged={!!result && !live} hidden={recall && !over && !close} hint={hint} romaji={prefs.romaji} />}
      <div aria-live="polite" className="flex min-h-6 items-center text-center text-[15px] text-balance">
        <AnimatePresence mode="wait">{message()}</AnimatePresence>
      </div>
      {/* One height for every state, so nothing above jumps when the turn ends. */}
      <div className={`flex w-full flex-col items-center justify-end ${tiles ? "" : "min-h-[9.75rem]"}`}>{controls()}</div>
    </div>
  );
}
