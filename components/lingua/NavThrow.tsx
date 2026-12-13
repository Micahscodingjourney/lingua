"use client";

/**
 * The little show above the bottom bar when you switch tabs: あ stands over
 * the tab you were on and throws い toward the tab you tapped, where a daruma
 * catches it on its head. Purely decorative; the bar handles navigation.
 */

import { motion } from "framer-motion";
import { Lifter, Thrown } from "./Mascot";

export const THROW_MS = 850;

const D = THROW_MS / 1000;
const FLY_START = 0.18; // fraction of D: wind-up before the release
const FLY_END = 0.72; // fraction of D: い lands on the daruma

const LIFTER = 34;
const THROWN = 24;
const DARUMA = 36;

export function NavThrow({ from, to }: { from: number; to: number }) {
  const dir = Math.sign(to - from) || 1;
  const arc = 46 + Math.min(Math.abs(to - from), 300) * 0.18;
  const landY = -(DARUMA * 0.92); // top of the daruma's head, relative to the ground
  const startY = -(LIFTER * 1.0);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-full h-36 overflow-visible">
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ duration: D + 0.25, times: [0, 0.1, 0.85, 1] }}
      >
        {/* あ, leaning back then following through toward the tap */}
        <motion.div
          className="absolute bottom-1"
          style={{ left: from - LIFTER / 2, width: LIFTER, originY: 1 }}
          animate={{ rotate: [0, -14 * dir, 12 * dir, 0], scaleY: [1, 0.9, 1.05, 1] }}
          transition={{ duration: D * 0.6, times: [0, 0.3, 0.55, 1], ease: "easeInOut" }}
        >
          <Lifter />
        </motion.div>

        {/* daruma waiting at the target tab, wobbling when い lands */}
        <motion.div
          className="absolute bottom-1"
          style={{ left: to - DARUMA / 2, width: DARUMA, originY: 1 }}
          initial={{ y: 8, opacity: 0 }}
          animate={{
            y: [8, 0, 0, 3, 0],
            opacity: [0, 1, 1, 1, 1],
            rotate: [0, 0, 0, 10 * dir, 0],
            scaleY: [1, 1, 1, 0.86, 1],
          }}
          transition={{ duration: D, times: [0, 0.25, FLY_END, FLY_END + 0.08, 1], ease: "easeOut" }}
        >
          <Daruma />
        </motion.div>

        {/* い, flying in an arc and spinning */}
        <motion.div
          className="absolute bottom-1"
          style={{ left: -THROWN / 2, width: THROWN }}
          initial={{ x: from, y: startY, rotate: 0 }}
          animate={{
            x: [from, from - 6 * dir, from - 6 * dir, to, to],
            y: [startY, startY + 4, startY - arc, landY, landY],
            rotate: [0, -15 * dir, 160 * dir, 360 * dir, 360 * dir],
          }}
          transition={{
            duration: D,
            times: [0, FLY_START * 0.6, FLY_START + (FLY_END - FLY_START) / 2, FLY_END, 1],
            ease: ["easeOut", "linear", "easeIn", "linear"],
            x: { duration: D, times: [0, FLY_START * 0.6, FLY_START, FLY_END, 1], ease: "linear" },
          }}
        >
          <Thrown />
        </motion.div>
      </motion.div>
    </div>
  );
}

/** A daruma: round red body, cream face, eyebrows and a gold 福 on the belly. */
export function Daruma() {
  return (
    <svg viewBox="0 0 80 84" className="w-full h-auto overflow-visible">
      <ellipse cx="40" cy="80" rx="22" ry="3.5" fill="var(--color-forest-900)" opacity="0.2" />
      <path
        d="M40 4 C62 4 76 22 76 46 C76 68 62 80 40 80 C18 80 4 68 4 46 C4 22 18 4 40 4 Z"
        fill="#c8553d"
        stroke="var(--color-ink)"
        strokeWidth="3"
      />
      <ellipse cx="40" cy="34" rx="22" ry="18" fill="#fffdf6" stroke="var(--color-ink)" strokeWidth="2" />
      <path d="M24 26 Q30 20 36 25" stroke="var(--color-ink)" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M44 25 Q50 20 56 26" stroke="var(--color-ink)" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="31" cy="33" r="5.5" fill="#fff" stroke="var(--color-ink)" strokeWidth="2" />
      <circle cx="49" cy="33" r="5.5" fill="#fff" stroke="var(--color-ink)" strokeWidth="2" />
      <circle cx="31" cy="33" r="2.6" fill="var(--color-ink)" />
      <circle cx="49" cy="33" r="2.6" fill="var(--color-ink)" />
      <path d="M33 44 Q40 49 47 44" stroke="var(--color-ink)" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <text
        x="40"
        y="72"
        textAnchor="middle"
        fontSize="16"
        fill="var(--color-kin)"
        style={{ fontFamily: "var(--font-noto-serif-jp), serif", fontWeight: 700 }}
      >
        福
      </text>
    </svg>
  );
}
