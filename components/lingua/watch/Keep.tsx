"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { holding } from "@/lib/lingua/watch/cards";
import { haptic } from "@/lib/native/haptics";
import { forgetCard, saveCard, useProgress, type NewCard } from "@/lib/phrases/progress";
import { NightButton } from "./parts";

/** The learner's phrase cards, seen from a film. */
export function useCards() {
  const progress = useProgress();
  return {
    holding: (base: string) => holding(base, progress),
    keep(cards: NewCard[]) {
      haptic("tick");
      cards.forEach(saveCard);
    },
    /** Put a card back. Only while it is fresh: a practiced one has a history to lose. */
    putBack(card: NewCard) {
      haptic("tick");
      forgetCard(card.text);
    },
  };
}

/** A phrase card the size of a stamp: an outline until the word is kept, then wrapped in red like all of the learner's own cards. */
export function MiniCard({ text, kept }: { text: string; kept: boolean }) {
  const still = useReducedMotion();
  return (
    <span aria-hidden="true" className="relative block h-[30px] w-[22px] shrink-0">
      <span className={`absolute inset-0 grid place-items-center rounded-[5px] border-[1.5px] border-dashed border-current transition-opacity duration-200 ${kept ? "opacity-0" : "opacity-80"}`}>
        <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M5 1.2v7.6M1.2 5h7.6" />
        </svg>
      </span>
      <AnimatePresence initial={false}>
        {kept && (
          <motion.span
            lang="ja"
            initial={still ? false : { y: -16, rotate: 14, opacity: 0 }}
            animate={{ y: 0, rotate: -5, opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ type: "spring", stiffness: 420, damping: 19 }}
            className="font-jp absolute inset-0 grid place-items-center rounded-[5px] border-2 border-shu bg-[#fdfaf0] text-[13px] leading-none font-semibold text-ink"
          >
            {Array.from(text)[0]}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/** For the word panel. */
export function KeepButton({ card, className }: { card: NewCard; className?: string }) {
  const cards = useCards();
  const state = cards.holding(card.text);
  return (
    <NightButton quiet={state !== "none"} disabled={state === "held"} onClick={() => (state === "none" ? cards.keep([card]) : cards.putBack(card))} className={`!px-3 ${className}`}>
      <MiniCard text={card.text} kept={state !== "none"} />
      {state === "none" ? "Keep as a card" : "In your cards"}
    </NightButton>
  );
}
