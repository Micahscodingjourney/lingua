"use client";

/**
 * A little mascot that crouches, jumps and lands while holding a buddy over
 * its head. The default art is Lingua's own onigiri character holding an あ
 * stamp.
 *
 * Local art: drop your own images in public/local/ (git-ignored) and set the
 * flags in .env.local, then restart `npm run dev`:
 *   NEXT_PUBLIC_LOCAL_MASCOT=1       -> public/local/mascot.png (the body)
 *   NEXT_PUBLIC_LOCAL_MASCOT_HELD=1  -> public/local/mascot-held.png (held overhead)
 * Either one can be used alone. These files never leave your machine.
 */

import { motion, useReducedMotion, type Transition } from "framer-motion";

const LOCAL_BODY = process.env.NEXT_PUBLIC_LOCAL_MASCOT === "1";
const LOCAL_HELD = process.env.NEXT_PUBLIC_LOCAL_MASCOT_HELD === "1";

const DURATION = 1.4;
// crouch -> launch -> peak -> fall -> land squash -> settle
const TIMES = [0, 0.18, 0.45, 0.72, 0.8, 1];
const loop: Transition = { duration: DURATION, times: TIMES, ease: "easeInOut", repeat: Infinity };

export function Mascot({ size = 120, label = "Lingua mascot" }: { size?: number; label?: string }) {
  const reduce = useReducedMotion();
  const still = !!reduce;

  const jump = still
    ? {}
    : {
        y: [0, 4, -size * 0.38, -size * 0.06, 2, 0],
        scaleY: [1, 0.86, 1.08, 1.02, 0.88, 1],
        scaleX: [1, 1.1, 0.94, 0.98, 1.1, 1],
      };
  // The held buddy trails the body a little, so it bobs and tilts on its own.
  const held = still
    ? {}
    : {
        y: [0, 6, -4, -10, 6, 0],
        rotate: [0, -4, 6, -3, 4, 0],
      };
  const shadow = still
    ? {}
    : {
        scaleX: [1, 1.12, 0.55, 0.85, 1.12, 1],
        opacity: [0.28, 0.32, 0.12, 0.2, 0.32, 0.28],
      };

  return (
    <div
      role="img"
      aria-label={label}
      className="relative mx-auto select-none"
      style={{ width: size, height: size * 1.55 }}
    >
      <motion.div
        aria-hidden
        className="absolute left-1/2 rounded-[50%] bg-[var(--color-forest-900)]"
        style={{ bottom: 0, width: size * 0.62, height: size * 0.1, x: "-50%" }}
        animate={shadow}
        transition={{ ...loop, ease: "easeInOut" }}
      />
      <motion.div
        aria-hidden
        className="absolute inset-x-0"
        style={{ bottom: size * 0.04, originY: 1 }}
        animate={jump}
        transition={loop}
      >
        <motion.div
          className="mx-auto"
          style={{ width: size * 0.62, marginBottom: -size * 0.08 }}
          animate={held}
          transition={{ ...loop, delay: 0.06 }}
        >
          {LOCAL_HELD ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/local/mascot-held.png" alt="" className="w-full h-auto" draggable={false} />
          ) : (
            <HeldStamp />
          )}
        </motion.div>
        <div className="mx-auto" style={{ width: size }}>
          {LOCAL_BODY ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/local/mascot.png" alt="" className="w-full h-auto" draggable={false} />
          ) : (
            <OnigiriBody />
          )}
        </div>
      </motion.div>
    </div>
  );
}

/** Round red hanko-style stamp with あ, the thing being held up. */
function HeldStamp() {
  return (
    <svg viewBox="0 0 80 80" className="w-full h-auto">
      <circle cx="40" cy="40" r="34" fill="var(--color-shu)" />
      <circle cx="40" cy="40" r="28" fill="none" stroke="#fff" strokeWidth="2.5" opacity="0.85" />
      <text
        x="40"
        y="53"
        textAnchor="middle"
        fontSize="36"
        fill="#fff"
        style={{ fontFamily: "var(--font-noto-serif-jp), serif", fontWeight: 700 }}
      >
        あ
      </text>
    </svg>
  );
}

/** Onigiri with a nori band, little face and both arms raised. */
function OnigiriBody() {
  return (
    <svg viewBox="0 0 120 110" className="w-full h-auto">
      {/* arms reaching up to the stamp */}
      <path d="M34 50 C24 36 26 18 36 6" stroke="var(--color-forest-700)" strokeWidth="7" strokeLinecap="round" fill="none" />
      <path d="M86 50 C96 36 94 18 84 6" stroke="var(--color-forest-700)" strokeWidth="7" strokeLinecap="round" fill="none" />
      {/* rice */}
      <path
        d="M60 14 C70 14 76 22 82 32 L104 72 C110 84 104 98 90 98 L30 98 C16 98 10 84 16 72 L38 32 C44 22 50 14 60 14 Z"
        fill="#fffdf6"
        stroke="var(--color-ink)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* nori */}
      <path d="M42 70 L78 70 L78 98 L42 98 Z" fill="var(--color-forest-900)" />
      {/* face */}
      <circle cx="49" cy="54" r="3.6" fill="var(--color-ink)" />
      <circle cx="71" cy="54" r="3.6" fill="var(--color-ink)" />
      <path d="M54 61 Q60 67 66 61" stroke="var(--color-ink)" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <ellipse cx="42" cy="62" rx="5" ry="3" fill="var(--color-shu)" opacity="0.35" />
      <ellipse cx="78" cy="62" rx="5" ry="3" fill="var(--color-shu)" opacity="0.35" />
      {/* feet */}
      <ellipse cx="46" cy="102" rx="9" ry="5" fill="var(--color-forest-700)" />
      <ellipse cx="74" cy="102" rx="9" ry="5" fill="var(--color-forest-700)" />
    </svg>
  );
}
