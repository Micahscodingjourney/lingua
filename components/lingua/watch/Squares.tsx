"use client";

import { motion, useReducedMotion } from "framer-motion";

export type SquaresState =
  /** The word is coming up in this line. */
  | "ahead"
  /** Waiting to be said. */
  | "live"
  /** Listening right now. */
  | "listening"
  | "wrong";

/**
 * A missing word as squares of genkō writing paper, one per beat. Your voice
 * inks them in as you speak. Hinted beats are printed faintly, like the
 * characters you trace over in a practice book.
 */
export function Squares({ beats, printed, hits, state }: { beats: string[]; printed: number; hits: readonly boolean[]; state: SquaresState }) {
  const still = useReducedMotion();
  const next = beats.findIndex((_, i) => !hits[i]);
  const size = beats.length <= 4 ? 44 : beats.length <= 5 ? 40 : beats.length <= 6 ? 36 : 32;
  const lit = state !== "ahead";
  return (
    <span className="inline-flex align-middle short:[zoom:0.8]" style={{ gap: 2 }} data-squares={state}>
      {beats.map((kana, i) => {
        const hit = !!hits[i];
        const missed = state === "wrong" && !hit;
        return (
          <motion.span
            key={i}
            initial={false}
            animate={still ? {} : { y: hit ? [0, -4, 0] : 0, rotate: missed ? [0, -3, 3, -2, 0] : 0 }}
            transition={{ duration: 0.32, delay: missed ? i * 0.03 : 0 }}
            className={`font-jp relative grid place-items-center rounded-[5px] leading-none transition-[background-color,box-shadow] duration-300 ${
              lit ? "bg-[#fffdf6] text-ink" : "bg-night-3 text-paper"
            } ${missed ? "shadow-[inset_0_0_0_2px_var(--color-shu)]" : lit ? "shadow-[inset_0_0_0_1.5px_var(--color-rule),0_6px_16px_-8px_rgb(0_0_0/0.7)]" : "shadow-[inset_0_0_0_1.5px_rgb(143_185_161/0.35)]"}`}
            style={{ width: size, height: size, fontSize: size * 0.58 }}
          >
            {/* The dashed cross of the practice book. */}
            <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <path d="M20 3V37M3 20H37" stroke={lit ? "var(--color-rule)" : "rgb(143 185 161 / 0.25)"} strokeWidth="1" strokeDasharray="2.4 2.4" />
            </svg>
            {hit ? (
              <motion.span initial={still ? false : { scale: 1.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 520, damping: 24 }} className="relative font-semibold text-forest-900">
                {kana}
              </motion.span>
            ) : i < printed ? (
              <span className={`relative ${lit ? "text-ink/30" : "text-paper/45"}`}>{kana}</span>
            ) : (
              state === "listening" &&
              i === next && <motion.span aria-hidden="true" className="relative w-[2.5px] rounded-full bg-shu" style={{ height: size * 0.5 }} animate={still ? {} : { opacity: [1, 0.15, 1] }} transition={{ duration: 1, repeat: Infinity }} />
            )}
          </motion.span>
        );
      })}
    </span>
  );
}
