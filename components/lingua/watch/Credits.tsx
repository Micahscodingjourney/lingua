"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import type { NewCard } from "@/lib/phrases/progress";
import { rungOf, type WordEvent } from "@/lib/lingua/watch/ladder";
import type { TheaterState } from "@/lib/lingua/watch/theater";
import type { WatchWord } from "@/lib/lingua/watch/types";
import { Arrow, ButtonLink } from "../ui";
import { PauseIcon, PlayIcon } from "./icons";
import { MiniCard, useCards } from "./Keep";
import { Steps } from "./Sheets";

export interface Tonight {
  word: WatchWord & { base: string };
  line: number;
  /** Said at once, said with a hint or a second try, picked from the list, met, or shown. */
  how: "said" | "helped" | "picked" | "met" | "again";
}

const BEST: Record<WordEvent, number> = { said: 4, helped: 3, missed: 1, spot: 1, english: 1, known: 0, skipped: 0 };
const PICKED = 2;

/** One entry per word of the sitting, with the best thing that happened to it. Spoken ones first. */
export function wordsOf({ turns, lines }: Pick<TheaterState, "turns" | "lines">): Tonight[] {
  const best = new Map<string, Tonight & { score: number }>();
  for (const { line, word: i, event, picked } of turns) {
    const word = lines[line]?.words[i];
    const score = picked ? PICKED : BEST[event];
    if (!word?.base || !score) continue;
    const before = best.get(word.base);
    if (before && before.score >= score) continue;
    const how = picked ? "picked" : event === "said" || event === "helped" ? event : event === "missed" ? "again" : "met";
    best.set(word.base, { word: { ...word, base: word.base }, line, score, how });
  }
  return [...best.values()].sort((a, b) => b.score - a.score).map(({ word, line, how }) => ({ word, line, how }));
}

const aloud = ({ how }: Tonight) => how === "said" || how === "helped";
// Keeps the number on the same line as its word.
const count = (words: number) => `${words}\u00a0${words === 1 ? "word" : "words"}`;
const stampSize = (word: string) => (word.length <= 3 ? "text-lg" : word.length <= 5 ? "text-[15px]" : "text-[13px]");

export function Credits({
  state,
  xp,
  next = { href: "/dashboard/watch", label: "Pick another film" },
  thanks,
  cardOf,
  onClip,
  onAgain,
}: {
  state: TheaterState;
  xp: number;
  next?: { href: string; label: string };
  /** Who else made this film. */
  thanks?: string;
  /** The phrase card a word would make. */
  cardOf: (word: WatchWord, line: number) => NewCard | null;
  /** Play the moment a word came from. */
  onClip: (line: number | null) => void;
  onAgain: () => void;
}) {
  const still = useReducedMotion();
  const cards = useCards();
  const words = wordsOf(state);
  const loose = words.flatMap(({ word, line }) => (cards.holding(word.base) === "none" ? (cardOf(word, line) ?? []) : []));
  const kept = words.some(({ word }) => cards.holding(word.base) !== "none");
  const said = words.filter(aloud).length;
  const got = said || words.filter((w) => w.how === "picked").length;
  const more = words.length - got;
  const title = got ? `You ${said ? "said" : "caught"} ${count(got)}.` : words.length ? "Good watching." : "See you next time.";
  const subtitle = !words.length
    ? "Your place is saved."
    : !got
      ? `You met ${count(more)} tonight.`
      : more
        ? `${more} more ${more === 1 ? "is on its" : "are on their"} way.`
        : said
          ? "Every one out loud."
          : "Next time, try one out loud.";
  const rise = (delay: number) => ({ initial: still ? false : { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.45, ease: [0.22, 1, 0.36, 1] as const } }) as const;

  const row = (tonight: Tonight, i: number) => {
    const { word, line, how } = tonight;
    const stamped = aloud(tonight);
    const playing = state.clip === line;
    const card = cardOf(word, line);
    const held = cards.holding(word.base);
    return (
      <li key={word.base} className={`flex items-stretch ${i > 0 ? "border-t border-rule" : ""}`}>
        <button
          type="button"
          onClick={() => onClip(playing ? null : line)}
          aria-label={`${playing ? "Stop" : "Play"} the moment with ${word.text}, ${word.meaning}`}
          className="group flex min-w-0 flex-1 items-center gap-3.5 py-2.5 pr-1 pl-4 text-left transition-colors hover:bg-paper-2/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-forest-500"
        >
          <motion.span
            lang="ja"
            initial={still || !stamped ? false : { scale: 1.7, rotate: -16, opacity: 0 }}
            animate={{ scale: 1, rotate: stamped ? (i % 2 ? 3 : -4) : 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 380, damping: 18, delay: 0.35 + i * 0.09 }}
            className={`font-jp max-w-[42%] min-w-16 shrink-0 rounded-lg px-1.5 py-1.5 text-center leading-tight font-semibold ${stampSize(word.text)} border-2 ${stamped ? "border-shu text-shu" : how === "picked" ? "border-forest-500 text-forest-700" : "border-dashed border-rule text-ink"}`}
          >
            {word.text}
          </motion.span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 leading-snug font-semibold text-ink">{word.meaning}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-3">
              <span className={`flex items-center gap-1 text-sm ${playing ? "text-forest-700" : "text-ink-soft"}`}>
                <span className="-ml-1 text-forest-500 transition-colors group-hover:text-forest-700">{playing ? <PauseIcon size={15} /> : <PlayIcon size={15} />}</span>
                <span lang="ja" className="font-jp">
                  {word.reading ?? word.text}
                </span>
              </span>
              <Steps rung={rungOf(state.ladder, word.base)} onPaper name={how === "helped" ? "With help" : how === "picked" ? "Picked" : undefined} />
            </span>
          </span>
        </button>
        {(card || held === "held") && (
          <button
            type="button"
            onClick={() => card && (held === "none" ? cards.keep([card]) : cards.putBack(card))}
            disabled={held === "held"}
            aria-pressed={held !== "none"}
            aria-label={`Keep ${word.base} as a card`}
            className="grid w-15 shrink-0 place-items-center border-l border-dashed border-rule text-forest-700 transition-colors enabled:hover:bg-paper-2/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-forest-500"
          >
            <MiniCard text={word.base} kept={held !== "none"} />
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-6 pb-4 short:pt-3">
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
            <h1 className="font-display text-[27px] leading-tight sm:text-3xl">{title}</h1>
            <p className="mt-0.5 text-[15px] text-[#a9bab0]">
              {subtitle}
              {xp > 0 && <span className="ml-2 font-semibold whitespace-nowrap text-kin-light">+{xp} XP</span>}
            </p>
          </motion.div>
        </div>

        {words.length > 0 && (
          <motion.div {...rise(0.18)} className="mt-5 overflow-hidden rounded-2xl bg-[#fbf8f0] shadow-[0_18px_30px_-18px_rgb(0_0_0/0.8)]">
            <p className="flex items-baseline justify-between border-b-2 border-dashed border-rule px-4 py-2.5 text-xs font-semibold tracking-[0.14em] text-forest-500 uppercase">
              Tonight&apos;s words
              <span className="font-sans tracking-normal text-ink-soft normal-case">Hear it or keep it</span>
            </p>
            <ul>{words.map(row)}</ul>
            {(loose.length > 0 || kept) && (
              <p className="flex items-center justify-between gap-3 border-t-2 border-dashed border-rule px-4 py-1.5 text-sm font-semibold text-forest-700">
                {loose.length > 0 ? (
                  <button type="button" onClick={() => cards.keep(loose)} className="min-h-10 underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
                    {loose.length === 1 ? `Keep ${kept ? "the last one" : "it as a card"}` : kept ? `Keep the other ${loose.length}` : `Keep all ${loose.length} as cards`}
                  </button>
                ) : (
                  <span className="font-normal text-ink-soft">All in your cards</span>
                )}
                {kept && (
                  <Link href="/dashboard/phrases/mine" className="group flex min-h-10 items-center gap-1.5 underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
                    Practice them <Arrow />
                  </Link>
                )}
              </p>
            )}
          </motion.div>
        )}
        <motion.p {...rise(0.26)} className="mt-3 text-center">
          <button type="button" onClick={onAgain} className="min-h-10 px-3 text-sm font-medium text-[#a9bab0] underline-offset-4 hover:text-paper hover:underline focus-visible:underline focus-visible:outline-none">
            Watch again, with fewer hints
          </button>
        </motion.p>
        {thanks && <p className="mt-1 text-center text-[13px] text-[#8fa398]">{thanks}</p>}
      </div>

      <motion.div {...rise(0.26)} className="flex shrink-0 flex-col px-5 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <ButtonLink href={next.href} className="group w-full !bg-paper !text-forest-900 hover:!bg-white">
          {next.label} <Arrow />
        </ButtonLink>
      </motion.div>
    </div>
  );
}
