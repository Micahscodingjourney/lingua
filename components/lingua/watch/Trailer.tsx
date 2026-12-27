"use client";

import { useInView } from "framer-motion";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { WatchLine } from "@/lib/lingua/watch/types";
import type { LinePlan } from "@/lib/lingua/watch/weave";
import { Audience, type Mood } from "./Audience";
import { LineView } from "./Line";
import { Squares } from "./Squares";

const PARK = { text: "公園", reading: "こうえん", meaning: "park", base: "公園" };
const FIRST: WatchLine = { start: 0, end: 0, words: [{ text: "今日", reading: "きょう" }, { text: "は" }, PARK, { text: "に" }, { text: "行きます", reading: "いきます" }] };
const SECOND: WatchLine = { start: 1, end: 1, words: [{ text: "広い", reading: "ひろい" }, PARK, { text: "ですね" }] };
const TAPED: LinePlan = { treatments: ["plain", "plain", "english", "plain", "plain"], focus: 2 };
const BLANK: LinePlan = { treatments: ["plain", "say", "plain"], focus: 1, support: "start" };
const BEATS = ["こ", "う", "え", "ん"];

interface Step {
  ms: number;
  second?: boolean;
  /** The first line is over: its tape comes off. */
  over?: boolean;
  /** Squares filled so far. */
  hits?: number;
  answered?: boolean;
  mood: Mood;
}
const STEPS: Step[] = [
  { ms: 2600, mood: "watching" },
  { ms: 1700, over: true, mood: "watching" },
  { ms: 1500, second: true, hits: 0, mood: "yourTurn" },
  ...[1, 2, 3].map((hits) => ({ ms: 230, second: true, hits, mood: "yourTurn" as const })),
  { ms: 450, second: true, hits: 4, mood: "yourTurn" },
  { ms: 2700, second: true, answered: true, mood: "cheering" },
];
const LESS_MOTION = "(prefers-reduced-motion: reduce)";
/** Says no until the page has come alive, so the first picture is the one the server drew. */
const useStill = () =>
  useSyncExternalStore(
    (changed) => {
      const query = matchMedia(LESS_MOTION);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => matchMedia(LESS_MOTION).matches,
    () => false,
  );

/** One picture that says it all, for people who prefer things to stay still. */
const STILL: Step = { ms: 0, second: true, hits: 2, mood: "yourTurn" };

/** How it works, in ten seconds and without a word of explanation: English on a new word, then the word, then you say it. */
export function Trailer({ className = "" }: { className?: string }) {
  const still = useStill();
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { amount: 0.4 });
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (still || !seen) return;
    const t = setTimeout(() => setAt((n) => (n + 1) % STEPS.length), STEPS[at].ms);
    return () => clearTimeout(t);
  }, [at, seen, still]);

  const step = still ? STILL : STEPS[at];
  return (
    <div ref={box} aria-hidden="true" className={`pointer-events-none select-none ${className}`}>
      <div className="grid h-[104px] place-items-center px-2 text-center text-paper [&_[data-squares]]:[zoom:0.84] [&_p]:!text-[24px]">
        {step.second ? (
          <LineView
            key="second"
            line={SECOND}
            plan={BLANK}
            over={false}
            furigana="none"
            cheer={step.answered}
            blank={step.answered ? undefined : <Squares beats={BEATS} printed={0} hits={BEATS.map((_, i) => i < (step.hits ?? 0))} state="listening" />}
          />
        ) : (
          <LineView key="first" line={FIRST} plan={TAPED} over={!!step.over} furigana="none" />
        )}
      </div>
      <Audience mood={step.mood} />
    </div>
  );
}
