"use client";

/**
 * Lingua's mascots: two kana friends. あ lifts い overhead like a press,
 * winds up, tosses it into a spinning arc, catches it and does it again.
 * Under reduced motion they stand still with い held overhead.
 */

import { motion, useReducedMotion, type Transition } from "framer-motion";

const DURATION = 2.6;
// 0 rest · dip · press up · wind-up · throw · peak · fall · catch · settle
const TIMES = [0, 0.1, 0.22, 0.36, 0.44, 0.6, 0.78, 0.86, 1];
const loop: Transition = { duration: DURATION, times: TIMES, ease: "easeInOut", repeat: Infinity };

export function Mascot({ size = 120, label = "Lingua mascots あ and い" }: { size?: number; label?: string }) {
  const still = !!useReducedMotion();
  const s = size;

  // あ, the lifter. Pivots on its feet so the wind-up leans back.
  const lifter = still
    ? {}
    : {
        y: [0, 5, -2, 0, -3, 0, 0, 5, 0],
        scaleY: [1, 0.9, 1.06, 1, 1.04, 1, 1, 0.9, 1],
        scaleX: [1, 1.06, 0.97, 1, 0.98, 1, 1, 1.06, 1],
        rotate: [0, 0, 0, -12, 10, 2, 0, 0, 0],
      };
  // い, the one being thrown. Rests on あ's hands, flies up and spins.
  const thrown = still
    ? {}
    : {
        y: [0, 8, -s * 0.12, -s * 0.06, -s * 0.3, -s * 0.8, -s * 0.16, 6, 0],
        x: [0, 0, 0, -s * 0.16, s * 0.08, s * 0.04, 0, 0, 0],
        rotate: [0, 0, 0, -20, 10, 200, 360, 360, 360],
      };
  const shadow = still
    ? {}
    : {
        scaleX: [1, 1.1, 0.95, 1, 0.95, 1, 1, 1.1, 1],
        opacity: [0.25, 0.3, 0.22, 0.25, 0.22, 0.25, 0.25, 0.3, 0.25],
      };

  return (
    <div
      role="img"
      aria-label={label}
      className="relative mx-auto select-none"
      style={{ width: s * 1.4, height: s * 2.3 }}
    >
      <motion.div
        aria-hidden
        className="absolute left-1/2 rounded-[50%] bg-[var(--color-forest-900)]"
        style={{ bottom: 0, width: s * 0.7, height: s * 0.09, x: "-50%" }}
        animate={shadow}
        transition={loop}
      />
      <motion.div
        aria-hidden
        className="absolute left-1/2"
        style={{ bottom: s * 0.03, width: s, marginLeft: -s / 2, originY: 1 }}
        animate={lifter}
        transition={loop}
      >
        <Lifter />
      </motion.div>
      <motion.div
        aria-hidden
        className="absolute left-1/2"
        style={{ bottom: s * 0.93, width: s * 0.62, marginLeft: -s * 0.31 }}
        animate={thrown}
        transition={loop}
      >
        <Thrown />
      </motion.div>
    </div>
  );
}

const KANA_FONT = { fontFamily: "var(--font-noto-serif-jp), serif", fontWeight: 700 } as const;

/** あ on a paper tile, both arms up, feet planted. */
export function Lifter() {
  return (
    <svg viewBox="0 0 120 120" className="w-full h-auto overflow-visible">
      {/* arms up to the hands overhead */}
      <path d="M26 52 C12 40 14 16 30 2" stroke="var(--color-forest-700)" strokeWidth="7" strokeLinecap="round" fill="none" />
      <path d="M94 52 C108 40 106 16 90 2" stroke="var(--color-forest-700)" strokeWidth="7" strokeLinecap="round" fill="none" />
      <circle cx="30" cy="2" r="6" fill="var(--color-forest-700)" />
      <circle cx="90" cy="2" r="6" fill="var(--color-forest-700)" />
      {/* legs */}
      <path d="M44 100 L40 114" stroke="var(--color-forest-700)" strokeWidth="7" strokeLinecap="round" />
      <path d="M76 100 L80 114" stroke="var(--color-forest-700)" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="37" cy="115" rx="9" ry="4.5" fill="var(--color-forest-900)" />
      <ellipse cx="83" cy="115" rx="9" ry="4.5" fill="var(--color-forest-900)" />
      {/* tile */}
      <rect x="22" y="26" width="76" height="76" rx="18" fill="#fffdf6" stroke="var(--color-ink)" strokeWidth="3" />
      <text x="60" y="86" textAnchor="middle" fontSize="50" fill="var(--color-forest-700)" style={KANA_FONT}>
        あ
      </text>
      {/* face peeking over the glyph */}
      <circle cx="45" cy="38" r="3" fill="var(--color-ink)" />
      <circle cx="75" cy="38" r="3" fill="var(--color-ink)" />
      <ellipse cx="34" cy="46" rx="4.5" ry="2.6" fill="var(--color-shu)" opacity="0.35" />
      <ellipse cx="86" cy="46" rx="4.5" ry="2.6" fill="var(--color-shu)" opacity="0.35" />
    </svg>
  );
}

/** い on a red tile, little legs kicking, having a great time. */
export function Thrown() {
  return (
    <svg viewBox="0 0 80 84" className="w-full h-auto overflow-visible">
      <path d="M28 66 L22 80" stroke="var(--color-forest-900)" strokeWidth="5" strokeLinecap="round" />
      <path d="M52 66 L58 80" stroke="var(--color-forest-900)" strokeWidth="5" strokeLinecap="round" />
      <path d="M10 34 L-2 22" stroke="var(--color-forest-900)" strokeWidth="5" strokeLinecap="round" />
      <path d="M70 34 L82 22" stroke="var(--color-forest-900)" strokeWidth="5" strokeLinecap="round" />
      <rect x="6" y="6" width="68" height="64" rx="16" fill="var(--color-shu)" stroke="var(--color-ink)" strokeWidth="3" />
      <text x="40" y="58" textAnchor="middle" fontSize="40" fill="#fff" style={KANA_FONT}>
        い
      </text>
      <circle cx="27" cy="18" r="2.6" fill="#fff" />
      <circle cx="53" cy="18" r="2.6" fill="#fff" />
      <path d="M35 22 Q40 27 45 22" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}
