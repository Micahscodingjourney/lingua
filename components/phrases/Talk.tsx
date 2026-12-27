"use client";

import { useEffect, useEffectEvent, useRef, useState, type Ref } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Arrow, Button, ButtonLink, TopBar } from "@/components/lingua/ui";
import { Lifter, Thrown } from "@/components/lingua/Mascot";
import { getDeck, type DialogueLine } from "@/lib/phrases";
import { recordAnswer, useProgress } from "@/lib/phrases/progress";
import { counts } from "@/lib/phrases/schedule";
import { SpeakerIcon } from "./icons";
import { PhraseText } from "./PhraseText";
import { SpeakBox } from "./SpeakBox";
import { useVoice, warmUp, type Voice } from "./useVoice";

/** English under a strip of tape. Lift it when you need it. */
function Taped({ text }: { text: string }) {
  const [lifted, setLifted] = useState(false);
  return (
    <span className="relative mt-1.5 inline-block">
      <span className={`text-sm leading-snug text-ink-soft transition-opacity duration-300 ${lifted ? "" : "opacity-0"}`} aria-hidden={!lifted}>
        {text}
      </span>
      <AnimatePresence>
        {!lifted && (
          <motion.button
            type="button"
            onClick={() => setLifted(true)}
            exit={{ rotate: 7, y: -16, opacity: 0 }}
            transition={{ duration: 0.32, ease: "easeIn" }}
            style={{ originX: 0, rotate: -0.6 }}
            className="absolute -inset-x-1 -inset-y-0.5 min-w-24 rounded-[2px] bg-[repeating-linear-gradient(115deg,#e6d3a3_0_7px,#eddcb2_7px_14px)] text-left text-[11px] font-semibold tracking-wide text-ink/55 shadow-[0_1px_2px_rgb(28_36_32/0.16)] before:absolute before:-inset-3 before:content-['']"
          >
            <span className="px-2">English</span>
          </motion.button>
        )}
      </AnimatePresence>
    </span>
  );
}

/** One turn of the conversation: あ is the person you're talking to, い is you. */
function Bubble({ ref, line, voice, live, locked }: { ref: Ref<HTMLLIElement>; line: DialogueLine; voice: Voice; live: boolean; locked: boolean }) {
  const you = line.who === "you";
  const still = useReducedMotion();
  return (
    <motion.li ref={ref} initial={still ? false : { opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 24 }} className={`flex items-end gap-2 ${you ? "flex-row-reverse" : ""}`}>
      <motion.span aria-hidden="true" className="mb-0.5 block w-8 shrink-0 origin-bottom" animate={voice.playing && !still ? { rotate: [0, -7, 7, 0] } : { rotate: 0 }} transition={voice.playing && !still ? { duration: 0.55, repeat: Infinity } : { duration: 0.2 }}>
        {you ? <Thrown /> : <Lifter />}
      </motion.span>
      <div className={`max-w-[80%] rounded-2xl border px-3.5 pt-1.5 pb-2.5 ${you ? "rounded-br-md border-forest-300 bg-forest-50" : "rounded-bl-md border-rule bg-white"}`}>
        <div className="flex items-end gap-1.5">
          <PhraseText words={line.words} size="md" align="start" lit={live ? (voice.lit ?? 0) : null} />
          <button type="button" disabled={locked} onClick={() => void voice.play()} aria-label={`Hear “${line.text}” again`} className={`-mr-2 mb-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors hover:bg-ink/5 ${voice.playing ? "text-shu" : "text-ink-soft"}`}>
            <SpeakerIcon size={18} />
          </button>
        </div>
        {you ? <p className="mt-1 text-sm leading-snug text-ink-soft">{line.meaning}</p> : <Taped text={line.meaning} />}
      </div>
    </motion.li>
  );
}

/** A line in the conversation. While `live`, the voice says it, and `onHeard` follows. */
function Spoken({ line, live, locked, follow, onHeard }: { line: DialogueLine; live: boolean; locked: boolean; follow: boolean; onHeard: () => void }) {
  const voice = useVoice(line);
  const { play, playing, stop } = voice;
  const [started, setStarted] = useState(false);
  const item = useRef<HTMLLIElement>(null);
  const heard = useEffectEvent(onHeard);

  useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => {
      setStarted(true);
      void play();
    }, 350);
    return () => {
      clearTimeout(t);
      stop();
      setStarted(false);
    };
  }, [live, play, stop]);

  // Watching the voice rather than that one play means asking to hear it again just holds the conversation up.
  const done = live && started && !playing;
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(heard, 450);
    return () => clearTimeout(t);
  }, [done]);

  useEffect(() => {
    if (live && follow) item.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [live, follow]);

  return <Bubble ref={item} line={line} voice={voice} live={live && !done} locked={locked && !live} />;
}

const EYEBROW = "text-xs font-semibold uppercase tracking-[0.18em] text-forest-500";

/** A conversation with one side missing: yours. Say each of your lines and the other person answers. */
export default function Talk({ deckId }: { deckId: string }) {
  const deck = getDeck(deckId)!;
  const { title, setting, lines } = deck.dialogue;
  const { cards } = useProgress();
  /** The line being said. -1 before it starts, `lines.length` once it's over. */
  const [at, setAt] = useState(-1);
  /** The line playing while the finished conversation is heard through. */
  const [replay, setReplay] = useState<number | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const back = `/dashboard/phrases/${deck.id}`;
  const line = lines[at];
  const over = at >= lines.length;

  useEffect(() => warmUp(lines.map((l) => l.id)), [lines]);
  useEffect(() => {
    if (at >= 0) end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [at]);

  if (at < 0) {
    return (
      <div data-focus className="flex min-h-dvh flex-col">
        <TopBar progress={0} backHref={back} />
        <section className="pb-safe-8 flex flex-1 flex-col px-5">
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <div aria-hidden="true" className="mb-2 flex items-end gap-6">
              <span className="block w-24">
                <Lifter />
              </span>
              <span className="block w-20">
                <Thrown />
              </span>
            </div>
            <p className={EYEBROW}>{deck.title}</p>
            <h1 className="font-display text-4xl leading-tight text-balance">{title}</h1>
            <p className="max-w-sm text-[17px] leading-relaxed text-balance text-ink-soft">{setting}</p>
          </div>
          <Button className="group w-full" onClick={() => setAt(0)}>
            Start talking <Arrow />
          </Button>
        </section>
      </div>
    );
  }

  const spoken = lines.slice(0, over ? undefined : line.who === "you" ? at : at + 1);
  return (
    <div data-focus className="flex min-h-dvh flex-col">
      <TopBar progress={at / lines.length} backHref={back} />
      <ol className="flex-1 space-y-4 px-5 pt-2 pb-6" aria-label={title}>
        {spoken.map((l, i) => (
          <Spoken key={l.id} line={l} live={over ? replay === i : i === at} locked={over ? replay !== null : line.who === "them"} follow={over} onHeard={() => (over ? setReplay(i + 1 < lines.length ? i + 1 : null) : setAt(at + 1))} />
        ))}
      </ol>
      <AnimatePresence mode="wait">
        {over ? (
          <motion.div key="over" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.2 }} className="pb-safe-8 sticky bottom-0 rounded-t-3xl border-t border-rule bg-paper px-5 pt-6 text-center shadow-[0_-14px_34px_-22px_rgb(18_48_31/0.5)]">
            <h2 className="font-display text-2xl">You just held a conversation</h2>
            <p className="mt-1 mb-5 text-balance text-ink-soft">Now hear it the whole way through, with your eyes shut if you like.</p>
            <Button variant="ghost" className="w-full" onClick={() => setReplay(replay === null ? 0 : null)}>
              {replay === null ? "Hear it all" : "Stop"}
            </Button>
            <ButtonLink href={back} className="group mt-3 w-full">
              Back to the deck <Arrow />
            </ButtonLink>
          </motion.div>
        ) : line.who === "you" ? (
          <motion.div key={line.id} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.25 }} className="pb-safe-8 sticky bottom-0 rounded-t-3xl border-t border-rule bg-paper px-5 pt-5 shadow-[0_-14px_34px_-22px_rgb(18_48_31/0.5)]">
            <YourTurn
              line={line}
              others={deck.phrases}
              onDone={({ correct, helped }) => {
                const { phraseId } = line;
                // A phrase that hasn't been met stays new, so its own round still teaches it.
                if (phraseId && cards[phraseId] && correct && counts(cards[phraseId].say, Date.now())) recordAnswer({ phraseId, skill: "say", correct, helped });
                setAt(at + 1);
              }}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <div ref={end} />
    </div>
  );
}

function YourTurn({ line, others, onDone }: { line: DialogueLine; others: Parameters<typeof SpeakBox>[0]["others"]; onDone: Parameters<typeof SpeakBox>[0]["onDone"] }) {
  const voice = useVoice(line);
  return (
    <>
      <p className={`text-center ${EYEBROW}`}>Your turn. Say</p>
      <p className="mt-1 mb-4 text-center font-display text-2xl leading-tight text-balance">{line.meaning}</p>
      <SpeakBox recall target={line} voice={voice} others={others} onDone={onDone} />
    </>
  );
}
