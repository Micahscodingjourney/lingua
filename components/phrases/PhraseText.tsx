"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Fragment } from "react";
import type { PhraseWord } from "@/lib/phrases";
import { furigana } from "@/lib/phrases/furigana";
import { pitchOf, type PitchBeat } from "@/lib/phrases/recordings";
import { romajiWords } from "@/lib/phrases/romaji";
import { splitMora, stripUnspoken } from "@/lib/speech/kana";

/** One word with furigana over its kanji. */
export function Word({ word }: { word: PhraseWord }) {
  return (
    <>
      {furigana(word.text, word.reading).map((r, i) =>
        r.over ? (
          <ruby key={i}>
            {r.text}
            <rt className="font-sans text-[0.42em] font-medium tracking-tight text-ink-soft">{r.over}</rt>
          </ruby>
        ) : (
          <span key={i}>{r.text}</span>
        ),
      )}
    </>
  );
}

const SIZE = { lg: "text-[2rem]", md: "text-2xl", sm: "text-lg" } as const;

interface Run extends PhraseWord {
  /** The beat it starts on. */
  start: number;
}

/** Words with the beat each starts on, and punctuation tucked in behind the word before it. */
function toRuns(words: PhraseWord[]): (Run & { tail: string })[] {
  const out: (Run & { tail: string })[] = [];
  let at = 0;
  for (const w of words) {
    const beats = splitMora(stripUnspoken(w.reading ?? w.text)).length;
    if (!beats && out.length) out[out.length - 1].tail += w.text;
    else out.push({ ...w, start: at, tail: "" });
    at += beats;
  }
  return out;
}

/** Keep は, です, か and the like on the line of the word they lean on. */
function toChunks<T extends PhraseWord>(runs: T[]): T[][] {
  const out: T[][] = [];
  for (const r of runs) {
    if (out.length && !r.meaning && r.text.length <= 2) out[out.length - 1].push(r);
    else out.push([r]);
  }
  return out;
}

/**
 * A phrase set word by word. With `gloss`, each word's English sits right
 * under it, so the learner sees how Japanese puts the thought together. With
 * `lit`, words appear as the voice reaches them.
 */
export function PhraseText({ words, gloss = false, size = "lg", align = "center", lit = null }: { words: PhraseWord[]; gloss?: boolean; size?: keyof typeof SIZE; align?: "center" | "start"; lit?: number | null }) {
  const still = useReducedMotion();
  const runs = toRuns(words);
  const type = `font-jp leading-[1.7] font-semibold ${SIZE[size]}`;
  if (!gloss)
    return (
      <p lang="ja" className={`${type} ${align === "center" ? "text-center" : ""}`}>
        {toChunks(runs).map((chunk, i) => (
          <Fragment key={i}>
            {/* Lines may break here, never inside a chunk. */}
            <wbr />
            <span className="whitespace-nowrap">
              {chunk.map((r) => (
                <span key={r.start} className={`transition-opacity duration-200 ${lit !== null && r.start >= lit ? "opacity-20" : ""}`}>
                  <Word word={r} />
                  {r.tail}
                </span>
              ))}
            </span>
          </Fragment>
        ))}
      </p>
    );
  return (
    <p lang="ja" className={`${type} flex flex-wrap items-baseline justify-center gap-x-2.5 gap-y-2`}>
      {runs.map((r, i) => (
        <span key={i} className="flex flex-col items-center">
          <span className="whitespace-nowrap">
            <Word word={r} />
            {r.tail}
          </span>
          <motion.span
            lang="en"
            initial={still ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 + i * 0.09, duration: 0.3 }}
            className="max-w-28 text-center font-sans text-xs leading-tight font-medium text-balance text-forest-500"
          >
            {r.meaning ?? " "}
          </motion.span>
        </span>
      ))}
    </p>
  );
}

/** Where the voice sits on one beat, drawn as a line: up, down, and the step to the next beat. */
function Contour({ beat, next, lit }: { beat: PitchBeat; next?: PitchBeat; lit: boolean }) {
  const y = beat.high ? 2 : 10;
  const to = next ? (next.high ? 2 : 10) : y;
  return (
    <svg viewBox="0 0 10 12" preserveAspectRatio="none" aria-hidden="true" className="h-3 w-full overflow-visible">
      <path d={`M0 ${y}H10V${to}`} fill="none" vectorEffect="non-scaling-stroke" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`transition-[stroke] duration-100 ${lit ? "stroke-kin" : "stroke-forest-300"}`} />
    </svg>
  );
}

/** Beats followed by a pause in the phrase, such as a comma. */
function pauses(reading: string): Set<number> {
  const out = new Set<number>();
  let n = 0;
  for (const run of reading.split(/([^ぁ-ゖァ-ヺー]+)/)) {
    if (/^[ぁ-ゖァ-ヺー]/.test(run)) n += splitMora(run).length;
    else if (run && n) out.add(n - 1);
  }
  return out;
}

/**
 * The phrase beat by beat, with the melody of the voice drawn above it.
 *
 * - `lit` inks beats in as the voice reaches them.
 * - `heard` marks what the learner said: green for beats that landed, red for
 *   beats that didn't (once `judged`).
 * - `hidden` shows empty squares, to be filled in by speaking.
 */
export function SoundLine({
  id,
  words,
  lit = null,
  heard,
  judged = false,
  hidden = false,
  hint = 0,
  romaji = false,
}: {
  id: string;
  words: PhraseWord[];
  lit?: number | null;
  heard?: { hit: boolean }[];
  judged?: boolean;
  hidden?: boolean;
  /** Beats to give away at the start. */
  hint?: number;
  romaji?: boolean;
}) {
  const reading = words.map((w) => w.reading ?? w.text).join("");
  const beats = splitMora(stripUnspoken(reading));
  const pitch = pitchOf(id);
  const roman = romaji ? romajiWords(words).flat() : [];
  const gaps = pauses(reading);
  return (
    <p lang="ja" role="img" aria-label={hidden && !judged ? `${beats.length} beats to say` : reading} className="flex flex-wrap items-end justify-center gap-y-3">
      {beats.map((kana, i) => {
        const hit = !!heard?.[i]?.hit;
        const missed = judged && heard && !hit;
        const shown = !hidden || hit || i < hint;
        const on = lit !== null && i < lit;
        const waiting = heard && !judged ? !hit : lit !== null && !on;
        const ink = missed ? "text-shu" : hit ? "text-forest-700" : waiting ? "text-ink/30" : "text-ink";
        return (
          <span key={i} aria-hidden="true" className={`flex flex-col items-center whitespace-nowrap ${kana.length > 1 ? "w-[2.35rem] tracking-[-0.12em]" : "w-[1.7rem]"} ${gaps.has(i) ? "mr-3" : ""}`}>
            {!hidden && pitch.length === beats.length && <Contour beat={pitch[i]} next={gaps.has(i) ? undefined : pitch[i + 1]} lit={on} />}
            <span
              className={`font-jp grid h-9 w-full place-items-center text-xl leading-none transition-[color,background-color,border-color] duration-150 ${
                hidden ? `rounded-md border ${hit ? "border-forest-300 bg-forest-50" : missed ? "border-shu/50 bg-shu-50" : "border-rule bg-white"}` : ""
              } ${ink}`}
              style={hidden ? { width: "calc(100% - 3px)" } : undefined}
            >
              {shown && (
                <motion.span key={hidden ? String(hit) : "kana"} initial={hidden ? { opacity: 0, filter: "blur(3px)", scale: 1.25 } : false} animate={{ opacity: 1, filter: "blur(0px)", scale: 1 }} transition={{ duration: 0.22 }}>
                  {kana}
                </motion.span>
              )}
            </span>
            {romaji && <span lang="en" className="h-4 font-sans text-[11px] leading-4 text-ink-soft">{shown ? roman[i] : ""}</span>}
          </span>
        );
      })}
    </p>
  );
}
