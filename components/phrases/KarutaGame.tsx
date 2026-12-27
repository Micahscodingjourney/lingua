"use client";

import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/lingua/ui";
import { Daruma } from "@/components/lingua/NavThrow";
import { haptic } from "@/lib/native/haptics";
import type { Phrase } from "@/lib/phrases";
import { decidingBeat, type Field, type FieldSize } from "@/lib/phrases/rounds";
import { splitMora, stripUnspoken } from "@/lib/speech/kana";
import { Card, EnglishFace, JapaneseFace } from "./Karuta";
import { useVoice, warmUp } from "./useVoice";
import { VoiceButtons } from "./VoiceButtons";

/** How one reading went. */
export interface Grab {
  phraseId: string;
  correct: boolean;
  /** Asked to hear it again first. */
  helped: boolean;
  /** Knew the card before the voice had finished, from enough of it to be sure. */
  early: boolean;
  /** Beats spoken by then, and in all. Null without a recording to count in. */
  after: number | null;
  beats: number;
  /** The phrase was read without its card on the mat. */
  absent: boolean;
}

type Moment = { kind: "listening" } | { kind: "right"; grab: Grab } | { kind: "wrong" } | { kind: "shown" };
const LISTENING: Moment = { kind: "listening" };

/** What the learner can take: a card, or the word that it isn't there. */
type Pick = Phrase | "not here";

/** Three rows need a tall screen, or the cards get too small to read. */
export const fieldSize = (): FieldSize => (window.innerHeight >= 740 ? 9 : 6);

/** As wide as the screen, unless that would push the last row off the bottom. The rest of the page takes about 20.5rem. */
const matWidth = (rows: number) => `min(100%, max(17rem, ((100svh - 20.5rem - ${(rows - 1) * 10}px) / ${rows}) * 52 / 73 * 3 + 20px))`;

const beatsOf = (p: Phrase) => splitMora(stripUnspoken(p.reading));

/** A dot per beat while the voice speaks, then the kana, with a gold line under the one that decides it. */
function Reading({ phrase, lit, open, after, decider }: { phrase: Phrase; lit: number | null; open: boolean; after: number | null; decider: number }) {
  const beats = beatsOf(phrase);
  const width = (kana: string) => (kana.length > 1 ? 1.7 : 1.08);
  const total = beats.reduce((n, k) => n + width(k), 0);
  return (
    <span className="@container block w-full">
      <span lang="ja" aria-hidden="true" className="font-jp flex h-9 items-center justify-center font-semibold" style={{ fontSize: `min(1.45rem, ${100 / total}cqw)` }}>
        {beats.map((kana, i) => {
          const spoken = open ? after === null || i < after : lit !== null && i < lit;
          return (
            <span key={i} className="relative grid h-full place-items-center leading-none whitespace-nowrap" style={{ width: `${width(kana)}em` }}>
              {open ? (
                <>
                  <motion.span initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }} className={spoken ? "text-forest-700" : "text-ink/30"}>
                    {kana}
                  </motion.span>
                  {i === decider - 1 && <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.25, duration: 0.25 }} className="absolute inset-x-[8%] bottom-0.5 h-[3px] rounded-full bg-kin" />}
                </>
              ) : (
                <span className={`h-[0.45em] max-h-2.5 w-[0.45em] max-w-2.5 rounded-full transition-[background-color,transform] duration-100 ${spoken ? "scale-125 bg-shu" : "bg-ink/15"}`} />
              )}
            </span>
          );
        })}
      </span>
    </span>
  );
}

/** The daruma reads the cards out. What it says appears beside it. */
function Reader({ speaking, children }: { speaking: boolean; children: ReactNode }) {
  const still = useReducedMotion();
  const sway = speaking && !still;
  return (
    <div className="flex items-end gap-3.5">
      <motion.span aria-hidden="true" className="mb-1 block w-16 shrink-0 origin-bottom" animate={sway ? { rotate: [0, -5, 5, 0], y: [0, -2, 0] } : { rotate: 0, y: 0 }} transition={sway ? { duration: 0.6, repeat: Infinity } : { duration: 0.2 }}>
        <Daruma />
      </motion.span>
      <div className="relative flex min-h-[5.5rem] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl border border-rule bg-white px-3 py-2 text-center shadow-card">
        <span aria-hidden="true" className="absolute bottom-7 -left-[7px] h-3 w-3 rotate-45 border-b border-l border-rule bg-white" />
        {children}
      </div>
    </div>
  );
}

/**
 * Karuta: the reader calls a phrase, you take its card. As in the real game
 * you may take it before the reading ends, and touching the wrong card is an
 * otetsuki. Missed phrases are read once more at the end.
 */
export function KarutaGame({ field, japanese = false, intro, onStart, onGrab, onProgress, onFinish }: { field: Field; japanese?: boolean; intro: string; onStart?: () => void; onGrab: (grab: Grab) => void; onProgress?: (done: number, total: number) => void; onFinish: (grabs: Grab[]) => void }) {
  const still = useReducedMotion();
  const [queue, setQueue] = useState(field.read);
  /** Which reading we're on. -1 until the learner says go. */
  const [turn, setTurn] = useState(-1);
  const [moment, setMoment] = useState<Moment>(LISTENING);
  const [taken, setTaken] = useState<string[]>([]);
  const [helped, setHelped] = useState(false);
  const [grabs, setGrabs] = useState<Grab[]>([]);
  const current = turn < 0 ? undefined : queue[turn];
  const voice = useVoice(current ?? field.read[0]);
  const { play, playing } = voice;

  const onMat = (p: Phrase) => field.cards.some((c) => c.id === p.id);
  const mayBeAbsent = field.read.some((p) => !onMat(p));
  const absent = !!current && !onMat(current);
  const decider = current && !absent ? decidingBeat(current, field.cards.filter((c) => !taken.includes(c.id))) : 0;

  useEffect(() => warmUp(field.read.map((p) => p.id)), [field]);
  useEffect(() => {
    if (turn >= 0) void play();
  }, [turn, play]);

  const next = useEffectEvent(() => {
    onProgress?.(turn + 1, queue.length);
    if (turn + 1 >= queue.length) return onFinish(grabs);
    setMoment(LISTENING);
    setHelped(false);
    setTurn(turn + 1);
  });
  // Once a card is taken and the voice is done, time to take in what was said, then the next reading.
  const waiting = (moment.kind === "right" || moment.kind === "shown") && !playing;
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(next, 1200);
    return () => clearTimeout(t);
  }, [waiting]);

  const take = (pick: Pick) => {
    if (!current) return;
    const card = pick === "not here" ? null : pick;
    if (card && taken.includes(card.id)) return;
    const correct = card ? card.id === current.id : absent;
    if (moment.kind === "wrong") {
      if (!correct) return;
      haptic("tick");
      return setMoment({ kind: "shown" });
    }
    if (moment.kind !== "listening") return;

    const beats = beatsOf(current).length;
    const after = voice.lit;
    // Taken before the deciding beat, it was luck.
    const early = correct && !absent && playing && !helped && (after === null || (after >= decider && after < beats));
    const grab: Grab = { phraseId: current.id, correct, helped, early, after, beats, absent };
    const again = grabs.some((g) => g.phraseId === current.id);
    if (!again) {
      onGrab(grab);
      setGrabs([...grabs, grab]);
    }
    haptic(correct ? "success" : "error");
    if (correct) {
      setMoment({ kind: "right", grab });
      if (card) setTaken([...taken, card.id]);
    } else {
      if (!again) setQueue([...queue, current]);
      setMoment({ kind: "wrong" });
      void play();
    }
  };

  const open = moment.kind !== "listening";

  const status = (): ReactNode => {
    if (!current) return intro;
    if (moment.kind === "wrong") return absent ? "This one isn't on the mat." : "Take the card with the gold ring.";
    if (moment.kind === "shown") return turn < field.read.length ? "We'll read it again at the end." : "That's the one.";
    if (moment.kind === "listening") return "Take the card you hear.";
    if (absent) return "Right. That one isn't here.";
    const { early, after, beats } = moment.grab;
    if (early && after) return `Yours after ${after} of ${beats} beats`;
    if (moment.grab.helped || decider >= beats) return "Yours";
    const opening = (
      <>
        “
        <span lang="ja" className="font-jp font-semibold text-ink">
          {beatsOf(current).slice(0, decider).join("")}
        </span>
        ”
      </>
    );
    return after !== null && after < decider ? <>Lucky! It takes {opening} to be sure.</> : <>Yours. {opening} was enough to tell.</>;
  };

  return (
    <div className="-mx-5 flex flex-1 flex-col gap-4 overflow-x-clip px-5">
      <Reader speaking={playing}>
        {current && <Reading phrase={current} lit={voice.lit} open={open} after={moment.kind === "right" && moment.grab.early ? moment.grab.after : null} decider={decider} />}
        <p aria-live="polite" className="text-sm leading-snug text-balance text-ink-soft">
          {status()}
        </p>
        <AnimatePresence>
          {moment.kind === "wrong" && (
            <motion.span key="otetsuki" lang="ja" initial={{ scale: 1.6, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: 5, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 380, damping: 18 }} className="font-jp absolute -top-4 -right-1 rounded-lg border-2 border-shu/50 bg-shu-50 px-2 py-0.5 text-sm font-semibold text-shu">
              お手つき
            </motion.span>
          )}
        </AnimatePresence>
      </Reader>

      <div className="flex flex-1 items-center justify-center">
        <div className="grid grid-cols-3 gap-2.5" style={{ width: matWidth(field.cards.length / 3) }}>
          {field.cards.map((card, i) => {
            const gone = taken.includes(card.id);
            const isIt = card.id === current?.id;
            const lit = moment.kind === "wrong" && isIt;
            const flipped = !japanese && (gone || ((moment.kind === "wrong" || moment.kind === "shown") && isIt));
            const col = i % 3;
            const front = japanese ? <JapaneseFace phrase={card} /> : <EnglishFace phrase={card} />;
            return (
              <motion.button
                key={card.id}
                type="button"
                disabled={!current || gone || (moment.kind === "wrong" && !isIt)}
                onPointerDown={(e) => {
                  // Karuta is about speed: take the card on touch, not when the finger lifts.
                  if (e.button === 0) take(card);
                }}
                onClick={(e) => {
                  // From a keyboard or a screen reader, which have no touch to go by.
                  if (e.detail === 0) take(card);
                }}
                aria-label={japanese ? card.text : card.meaning}
                aria-hidden={gone || undefined}
                className={`relative block touch-manipulation rounded-[7px] ${gone ? "pointer-events-none" : ""} ${lit ? "z-10 ring-4 ring-kin ring-offset-2 ring-offset-paper" : ""}`}
                initial={still ? false : { opacity: 0, y: 30, rotate: (col - 1) * 5 }}
                animate={gone ? { opacity: 0, x: still ? 0 : (col - 1) * 260, y: still ? 0 : -150, rotate: still ? 0 : (col - 1 || 0.4) * 38, scale: 1 } : { opacity: 1, x: 0, y: 0, rotate: 0, scale: lit ? 1.04 : 1 }}
                transition={gone ? { delay: still ? 0.6 : 0.62, duration: 0.42, ease: [0.5, 0, 0.9, 0.6] } : { delay: turn < 0 ? 0.05 * i : 0, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                whileTap={current && !open ? { scale: 0.95 } : undefined}
              >
                <Card front={front} back={japanese ? undefined : <JapaneseFace phrase={card} />} flipped={flipped} />
              </motion.button>
            );
          })}
        </div>
      </div>

      <div className="flex min-h-12 items-center justify-center gap-1">
        {current ? (
          <>
            {moment.kind === "listening" && <VoiceButtons voice={voice} onReplay={() => setHelped(true)} />}
            {mayBeAbsent && (moment.kind === "listening" || (moment.kind === "wrong" && absent)) && (
              <Button variant="ghost" className={`px-5 ${open ? "ring-4 ring-kin ring-offset-2 ring-offset-paper" : ""}`} onClick={() => take("not here")}>
                Not here
              </Button>
            )}
          </>
        ) : (
          <Button
            className="w-full"
            onClick={() => {
              onStart?.();
              setTurn(0);
            }}
          >
            Start the reading
          </Button>
        )}
      </div>
    </div>
  );
}
