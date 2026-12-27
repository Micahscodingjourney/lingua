"use client";

import { motion, useReducedMotion } from "framer-motion";
import { rungOf, type WordEvent } from "@/lib/lingua/watch/ladder";
import type { TheaterState } from "@/lib/lingua/watch/theater";
import type { WatchWord } from "@/lib/lingua/watch/types";
import { Arrow, ButtonLink } from "../ui";
import { PauseIcon, PlayIcon } from "./icons";
import { NightButton } from "./parts";
import { Steps } from "./Sheets";

export interface Tonight {
  word: WatchWord & { base: string };
  line: number;
  /** Said it, met it, or had it shown. */
  how: "said" | "met" | "again";
}

const BEST: Record<WordEvent, number> = { said: 3, helped: 2, missed: 1, spot: 1, english: 1, skipped: 0 };

/** One entry per word of the sitting, with the best thing that happened to it. Spoken ones first. */
export function wordsOf({ turns, lines }: Pick<TheaterState, "turns" | "lines">): Tonight[] {
  const best = new Map<string, Tonight & { score: number }>();
  for (const { line, word: i, event } of turns) {
    const word = lines[line]?.words[i];
    const score = BEST[event];
    if (!word?.base || !score) continue;
    const before = best.get(word.base);
    if (before && before.score >= score) continue;
    best.set(word.base, { word: { ...word, base: word.base }, line, score, how: score >= 2 ? "said" : event === "missed" ? "again" : "met" });
  }
  return [...best.values()].sort((a, b) => b.score - a.score).map(({ word, line, how }) => ({ word, line, how }));
}

export function Credits({
  state,
  xp,
  next = { href: "/dashboard/watch", label: "Pick another film" },
  onClip,
  onAgain,
}: {
  state: TheaterState;
  xp: number;
  next?: { href: string; label: string };
  /** Play the moment a word came from. */
  onClip: (line: number | null) => void;
  onAgain: () => void;
}) {
  const still = useReducedMotion();
  const words = wordsOf(state);
  const said = words.filter((w) => w.how === "said");
  const met = words.filter((w) => w.how !== "said");
  const rise = (delay: number) => ({ initial: still ? false : { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.45, ease: [0.22, 1, 0.36, 1] as const } }) as const;

  const row = ({ word, line, how }: Tonight, i: number) => {
    const playing = state.clip === line;
    return (
      <li key={word.base}>
        <button
          type="button"
          onClick={() => onClip(playing ? null : line)}
          aria-label={`${playing ? "Stop" : "Play"} the moment with ${word.text}, ${word.meaning}`}
          className={`flex w-full items-center gap-4 px-4 py-2.5 text-left transition-colors hover:bg-paper-2/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-forest-500 ${i > 0 ? "border-t border-rule" : ""}`}
        >
          <motion.span
            lang="ja"
            initial={still || how !== "said" ? false : { scale: 1.7, rotate: -16, opacity: 0 }}
            animate={{ scale: 1, rotate: how === "said" ? (i % 2 ? 3 : -4) : 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 380, damping: 18, delay: 0.35 + i * 0.09 }}
            className={`font-jp min-w-16 shrink-0 rounded-lg px-2 py-1.5 text-center text-lg leading-tight font-semibold ${how === "said" ? "border-2 border-shu text-shu" : "border-2 border-dashed border-rule text-ink"}`}
          >
            {word.text}
          </motion.span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-ink">{word.meaning}</span>
            <span lang="ja" className="font-jp block truncate text-sm text-ink-soft">
              {word.reading ?? word.text}
            </span>
          </span>
          <span className="[&_.bg-forest-300]:bg-forest-500 [&_.bg-kin-light]:bg-kin [&_.bg-night-3]:bg-rule max-[360px]:hidden">
            <Steps rung={rungOf(state.ladder, word.base)} />
          </span>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-forest-50 text-forest-700">{playing ? <PauseIcon size={18} /> : <PlayIcon size={18} />}</span>
        </button>
      </li>
    );
  };

  return (
    <div className="flex min-h-full flex-col px-5 pt-6 pb-safe-8">
      <div className="flex items-center gap-4">
        <motion.span
          lang="ja"
          aria-hidden="true"
          initial={still ? false : { scale: 1.8, rotate: -18, opacity: 0 }}
          animate={{ scale: 1, rotate: -5, opacity: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 17 }}
          className="font-jp grid h-18 w-18 shrink-0 place-items-center rounded-2xl border-[3px] border-shu text-4xl font-semibold text-[#e2826c]"
        >
          終
        </motion.span>
        <motion.div {...rise(0.1)}>
          <h1 className="font-display text-3xl leading-tight">{said.length ? `You said ${said.length} ${said.length === 1 ? "word" : "words"}.` : words.length ? "Good watching." : "See you next time."}</h1>
          <p className="mt-0.5 text-[15px] text-[#a9bab0]">
            {met.length ? `${met.length} more ${met.length === 1 ? "is" : "are"} on ${met.length === 1 ? "its" : "their"} way.` : words.length ? "Every one out loud." : "Your place is saved."}
            {xp > 0 && <span className="ml-2 font-semibold text-kin-light">+{xp} XP</span>}
          </p>
        </motion.div>
      </div>

      {words.length > 0 && (
        <motion.div {...rise(0.18)} className="mt-5 overflow-hidden rounded-2xl bg-[#fbf8f0] shadow-[0_18px_30px_-18px_rgb(0_0_0/0.8)]">
          <p className="flex items-baseline justify-between border-b-2 border-dashed border-rule px-4 py-2.5 text-xs font-semibold tracking-[0.14em] text-forest-500 uppercase">
            Tonight&apos;s words
            <span className="font-sans tracking-normal text-ink-soft normal-case">Tap to hear the moment again</span>
          </p>
          <ul>{[...said, ...met].map(row)}</ul>
        </motion.div>
      )}

      <motion.div {...rise(0.26)} className="mt-auto flex flex-col gap-2.5 pt-6">
        <ButtonLink href={next.href} className="group w-full !bg-paper !text-forest-900 hover:!bg-white">
          {next.label} <Arrow />
        </ButtonLink>
        <NightButton quiet onClick={onAgain}>
          Watch again, with fewer hints
        </NightButton>
      </motion.div>
    </div>
  );
}
