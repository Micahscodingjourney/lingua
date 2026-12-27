"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import type { Prefs } from "@/lib/lingua/watch/memory";
import { rubyParts } from "@/lib/lingua/watch/ruby";
import type { Treatment, WatchLine, WatchWord } from "@/lib/lingua/watch/types";
import type { LinePlan } from "@/lib/lingua/watch/weave";

/** Rows break where a speaker would breathe: particles, endings and punctuation stay with the word before them. */
const MAX_TOGETHER = 9;
function phrases(words: WatchWord[]): number[][] {
  const groups: number[][] = [];
  let length = 0;
  words.forEach((w, i) => {
    const punctuation = !/[\p{L}\p{N}]/u.test(w.text);
    const leans = !w.base && length + w.text.length <= MAX_TOGETHER;
    if (i > 0 && (punctuation || leans) && !/[。、！？!?\u3000]$/.test(words[i - 1].text)) {
      groups[groups.length - 1].push(i);
      length += w.text.length;
    } else {
      groups.push([i]);
      length = w.text.length;
    }
  });
  return groups;
}

type Look = "now" | "past";

function Ruby({ word, show }: { word: WatchWord; show: boolean }) {
  if (!show || !word.reading) return <>{word.text}</>;
  return (
    <>
      {rubyParts(word.text, word.reading).map((p, i) =>
        p.over ? (
          <ruby key={i}>
            {p.text}
            <rt className="text-[0.46em] font-normal tracking-tight select-none">{p.over}</rt>
          </ruby>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

const TAPES = ["#e9b9a6", "#e6cb8d", "#a9cdb7"];
const tapeOf = (s: string) => TAPES[Array.from(s).reduce((n, c) => n + c.charCodeAt(0), 0) % TAPES.length];

/** English on a strip of washi tape, stuck over the Japanese. It peels off once the line is over. */
function Tape({ english, on }: { english: string; on: boolean }) {
  const still = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {on && (
        <motion.span
          key="tape"
          initial={still ? false : { rotate: 5, scale: 1.12, opacity: 0 }}
          animate={{ rotate: -1.6, scale: 1, opacity: 1 }}
          exit={still ? { opacity: 0 } : { rotate: 16, x: 12, y: -34, opacity: 0, transition: { duration: 0.5, ease: [0.4, 0, 0.7, 0.4] } }}
          transition={{ type: "spring", stiffness: 420, damping: 24 }}
          style={{ backgroundColor: tapeOf(english), originX: 0, originY: 1 }}
          className="washi absolute inset-x-0 top-1/2 z-10 grid h-[1.42em] -translate-y-1/2 place-items-center font-sans font-bold whitespace-nowrap text-ink"
        >
          <span className="text-[0.62em] leading-none tracking-tight">{english}</span>
        </motion.span>
      )}
    </AnimatePresence>
  );
}

/** The teacher's red circle: right. It ends above the readings of the row below. */
function Maru() {
  const still = useReducedMotion();
  return (
    <svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute -top-[0.15em] -left-[0.55em] h-[calc(100%+0.4em)] w-[calc(100%+1.1em)] overflow-visible">
      <motion.path
        d="M54 4 C22 1 3 14 4 31 C5 49 26 58 52 57 C80 56 97 44 96 28 C95 12 74 2 44 6"
        fill="none"
        stroke="var(--color-shu)"
        strokeWidth="3.4"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        initial={still ? false : { pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.42, ease: [0.3, 0.1, 0.2, 1] }}
      />
    </svg>
  );
}

/** Long lines get smaller type, so the whole line stays in view on a phone. */
const sizeFor = (length: number) =>
  length <= 16 ? "text-[26px] sm:text-[31px]" : length <= 24 ? "text-[23px] sm:text-[29px]" : "text-[20px] sm:text-[26px]";

const COLOR: Record<Exclude<Treatment, "plain">, string> = { english: "text-kin-light", spot: "text-kin-light", say: "text-forest-300" };

export interface LineViewProps {
  line: WatchLine;
  plan: LinePlan;
  look?: Look;
  /** The line has played: tapes come off and marked words show their English. */
  over: boolean;
  furigana: Prefs["furigana"];
  /** The squares, while the blank is still open or ahead. */
  blank?: ReactNode;
  /** The blank was just answered, and how. */
  cheer?: boolean;
  onWord?: (word: number) => void;
}

export function LineView({ line, plan, look = "now", over, furigana, blank, cheer = false, onWord }: LineViewProps) {
  const past = look === "past";

  const cell = (word: WatchWord, i: number) => {
    const t = plan.treatments[i] ?? "plain";
    const taped = t === "english" && !over;
    const open = t === "say" && !!blank;
    if (open) return <span key={i} className="mx-1 inline-block align-middle leading-none">{blank}</span>;

    const answered = over || t === "say";
    const showRuby = !taped && ((t !== "plain" && answered) || furigana === "all" || (furigana === "unknown" && !word.known));
    const english = t !== "plain" ? word.meaning : undefined;
    const tappable = !past && !!onWord && !!(word.meaning || word.reading) && !taped;
    const body = (
      <span className={`relative inline-block text-center ${t !== "plain" && answered ? COLOR[t] : ""}`}>
        {/* Keeps room for the English, so nothing moves when it appears or comes off. */}
        {english && (
          <span aria-hidden="true" className={`invisible block h-0 px-2 font-sans font-bold whitespace-nowrap ${t === "english" ? "text-[0.62em]" : "text-[0.4em]"}`}>
            {english}
          </span>
        )}
        <span aria-hidden={taped || undefined} className={`${taped ? "invisible" : ""} ${t === "spot" && !over ? "border-b-2 border-dotted border-kin-light pb-px" : ""}`}>
          <Ruby word={word} show={showRuby} />
        </span>
        {english && t === "english" && <Tape english={english} on={taped} />}
        {english && answered && (
          <motion.span
            initial={past ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className={`absolute inset-x-[-1em] top-full -mt-[0.88em] font-sans leading-none font-semibold whitespace-nowrap ${past ? "text-[0.6em]" : "text-[0.42em]"}`}
          >
            {english}
          </motion.span>
        )}
        {t === "say" && cheer && <Maru />}
      </span>
    );
    return tappable ? (
      <button key={i} type="button" onClick={() => onWord(i)} className="rounded-md transition-colors hover:bg-white/10 focus-visible:outline-forest-300">
        {body}
      </button>
    ) : (
      <span key={i}>{body}</span>
    );
  };

  return (
    <p lang="ja" className={`font-jp text-balance ${past ? "text-[17px] leading-[2.5] text-[#8fa197]" : `leading-[2.3] text-paper ${sizeFor(line.words.reduce((n, w) => n + w.text.length, 0))} short:text-[20px]`}`}>
      {phrases(line.words).map((g) => (
        <span key={g[0]} className="whitespace-nowrap">
          {g.map((i) => cell(line.words[i], i))}
        </span>
      ))}
    </p>
  );
}
