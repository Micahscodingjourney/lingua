"use client";

import { AnimatePresence, motion, useReducedMotion, type TargetAndTransition } from "framer-motion";
import type { ReactNode } from "react";

/**
 * The row in front of you: あ, い and the daruma, watching the film. When it's
 * your turn to speak they turn around in their seats and look at you, and
 * they jump when you get it. Always below the player, never over it.
 */
export type Mood =
  /** Eyes on the screen. */
  | "watching"
  /** Turned around, waiting to hear you. */
  | "yourTurn"
  | "cheering"
  /** That wasn't it. */
  | "puzzled"
  /** Nothing on the screen for a moment. */
  | "dozing"
  /** Before the film, chatting. */
  | "greeting";

const KANA = { fontFamily: "var(--font-noto-serif-jp), serif", fontWeight: 700 } as const;
const INK = "var(--color-ink)";

function Tile({ kana, fill, ink, blush = false }: { kana: string; fill: string; ink: string; blush?: boolean }) {
  return (
    <svg viewBox="0 0 84 84" className="h-full w-full overflow-visible">
      <rect x="4" y="4" width="76" height="80" rx="18" fill={fill} stroke={INK} strokeWidth="3" />
      <text x="42" y="66" textAnchor="middle" fontSize="46" fill={ink} style={KANA}>
        {kana}
      </text>
      <circle cx="28" cy="18" r="3.2" fill={blush ? INK : "#fff"} />
      <circle cx="56" cy="18" r="3.2" fill={blush ? INK : "#fff"} />
      {blush ? (
        <>
          <ellipse cx="17" cy="26" rx="4.5" ry="2.6" fill="var(--color-shu)" opacity="0.35" />
          <ellipse cx="67" cy="26" rx="4.5" ry="2.6" fill="var(--color-shu)" opacity="0.35" />
        </>
      ) : (
        <path d="M37 21 Q42 26 47 21" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      )}
    </svg>
  );
}

function DarumaHead() {
  return (
    <svg viewBox="0 0 84 84" className="h-full w-full overflow-visible">
      <path d="M42 3 C66 3 80 22 80 48 L80 84 L4 84 L4 48 C4 22 18 3 42 3 Z" fill="var(--color-shu)" stroke={INK} strokeWidth="3" />
      <ellipse cx="42" cy="38" rx="25" ry="21" fill="#fffdf6" stroke={INK} strokeWidth="2" />
      <path d="M24 28 Q31 21 38 27M46 27 Q53 21 60 28" stroke={INK} strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="37" r="5" fill={INK} />
      <circle cx="52" cy="37" r="5" fill={INK} />
      <circle cx="33.6" cy="35.4" r="1.6" fill="#fff" />
      <circle cx="53.6" cy="35.4" r="1.6" fill="#fff" />
      <path d="M36 48 Q42 53 48 48" stroke={INK} strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Seen from behind: a dark shape with the light of the screen along its top edge. */
function Back({ round = false }: { round?: boolean }) {
  const outline = round ? "M42 3 C66 3 80 22 80 48 L80 84 L4 84 L4 48 C4 22 18 3 42 3 Z" : "M22 4 H62 A18 18 0 0 1 80 22 V84 H4 V22 A18 18 0 0 1 22 4 Z";
  const rim = round ? "M7 38 C10 18 22 4.5 42 4.5 C62 4.5 74 18 77 38" : "M5.5 26 V22 A16.5 16.5 0 0 1 22 5.5 H62 A16.5 16.5 0 0 1 78.5 22 V26";
  return (
    <svg viewBox="0 0 84 84" className="h-full w-full overflow-visible">
      <path d={outline} fill="#2b4a39" />
      <path d={rim} stroke="#dcebe2" strokeOpacity="0.8" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

interface Guest {
  id: string;
  /** For the hands on the back of the seat. */
  paper: string;
  front: ReactNode;
  back: ReactNode;
}
/** The neighbours, or the vowels that come after them, when あ and い are in the film. */
export type Company = "neighbours" | "vowels";
const GUESTS: Record<Company, Guest[]> = {
  neighbours: [
    { id: "a", paper: "#fffdf6", front: <Tile kana="あ" fill="#fffdf6" ink="var(--color-forest-700)" blush />, back: <Back /> },
    { id: "i", paper: "var(--color-shu)", front: <Tile kana="い" fill="var(--color-shu)" ink="#fff" />, back: <Back /> },
    { id: "daruma", paper: "var(--color-shu)", front: <DarumaHead />, back: <Back round /> },
  ],
  vowels: [
    { id: "u", paper: "#3b5b7a", front: <Tile kana="う" fill="#3b5b7a" ink="#fff" />, back: <Back /> },
    { id: "e", paper: "#efc766", front: <Tile kana="え" fill="#efc766" ink="var(--color-ink)" blush />, back: <Back /> },
    { id: "o", paper: "var(--color-forest-500)", front: <Tile kana="お" fill="var(--color-forest-500)" ink="#fff" />, back: <Back /> },
  ],
};

const FACING_YOU: Mood[] = ["yourTurn", "cheering", "puzzled", "greeting"];

function pose(mood: Mood, i: number): TargetAndTransition {
  const loop = { repeat: Infinity, ease: "easeInOut" as const, delay: i * 0.35 };
  switch (mood) {
    case "cheering":
      // They duck behind the seat and pop up again. The row is as tall as it looks, so nobody reaches the player.
      return { y: [0, 13, -2, 9, -2, 0], rotate: [0, 0, i % 2 ? 6 : -6, 0, i % 2 ? -5 : 5, 0], scaleY: [1, 0.86, 1.04, 0.92, 1.02, 1], transition: { duration: 0.95, delay: i * 0.08, ease: "easeOut" } };
    case "yourTurn":
      return { y: [0, -2.5, 0], rotate: 0, transition: { ...loop, duration: 1.5 } };
    case "puzzled":
      return { y: 0, rotate: [0, i % 2 ? 11 : -11], transition: { type: "spring", stiffness: 260, damping: 12 } };
    case "dozing":
      return { y: [2, 5, 2], rotate: [0, i % 2 ? 5 : -5, 0], transition: { ...loop, duration: 3.2 } };
    case "greeting":
      return { y: [0, -3, 0], rotate: [0, i % 2 ? 3 : -3, 0], transition: { ...loop, duration: 2.4 } };
    case "watching":
      // Now and then two of them lean together to whisper.
      return { y: 0, rotate: [0, 0, i === 0 ? 5 : i === 1 ? -5 : 0, i === 0 ? 5 : i === 1 ? -5 : 0, 0], transition: { duration: 11, times: [0, 0.7, 0.75, 0.9, 1], repeat: Infinity, ease: "easeInOut" } };
  }
}

function Seat({ guest, mood, i }: { guest?: Guest; mood: Mood; i: number }) {
  const still = !!useReducedMotion();
  const turned = FACING_YOU.includes(mood);
  return (
    <div className="relative h-[54px] w-[50px] shrink-0">
      {guest && (
        <motion.div className="absolute inset-x-[7px] bottom-[14px] h-9" style={{ originY: 1 }} animate={still ? { y: 0, rotate: 0 } : pose(mood, i)}>
          <div className="h-full w-full [perspective:260px]">
            <motion.div
              className="relative h-full w-full [transform-style:preserve-3d]"
              initial={false}
              animate={{ rotateY: turned ? 180 : 0 }}
              transition={still ? { duration: 0 } : { type: "spring", stiffness: 210, damping: 19, delay: i * 0.06 }}
            >
              <div className="absolute inset-0 [backface-visibility:hidden]">{guest.back}</div>
              <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]">{guest.front}</div>
            </motion.div>
          </div>
        </motion.div>
      )}
      {/* The seat, in front of whoever sits in it. */}
      <svg viewBox="0 0 50 26" className="absolute inset-x-0 bottom-0 h-[26px] w-full">
        <path d="M2 26 V13 A11 11 0 0 1 13 2 H37 A11 11 0 0 1 48 13 V26 Z" fill="var(--color-velvet)" />
        <path d="M2.8 14 V13 A10.2 10.2 0 0 1 13 2.8 H37 A10.2 10.2 0 0 1 47.2 13 V14" stroke="#e9b7a6" strokeOpacity="0.6" strokeWidth="1.4" fill="none" />
        <path d="M2 26 V19 H48 V26 Z" fill="var(--color-velvet-dark)" opacity="0.55" />
      </svg>
      {guest && turned && (
        // Little hands on the back of the seat.
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={still ? { duration: 0 } : { delay: 0.16 + i * 0.06 }} className="absolute inset-x-[9px] bottom-[21px] flex justify-between">
          {[0, 1].map((n) => (
            <span key={n} className="h-[6px] w-[9px] rounded-full border border-ink" style={{ background: guest.paper }} />
          ))}
        </motion.div>
      )}
    </div>
  );
}

export function Audience({ mood, company = "neighbours", className = "" }: { mood: Mood; company?: Company; className?: string }) {
  const still = useReducedMotion();
  // Empty seats on both sides fill the row, however wide it is.
  const spare = 12;
  return (
    <div aria-hidden="true" data-mood={mood} className={`pointer-events-none relative flex h-[54px] items-start justify-center overflow-clip select-none short:h-[38px] lg:[mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)] ${className}`}>
      {Array.from({ length: spare }, (_, i) => (
        <Seat key={`l${i}`} mood={mood} i={i} />
      ))}
      {GUESTS[company].map((g, i) => (
        <Seat key={g.id} guest={g} mood={mood} i={i} />
      ))}
      {Array.from({ length: spare }, (_, i) => (
        <Seat key={`r${i}`} mood={mood} i={i} />
      ))}
      <AnimatePresence>
        {mood === "dozing" && !still && (
          <motion.div exit={{ opacity: 0 }} className="absolute bottom-7 left-1/2 ml-17 font-display text-forest-300">
            {["z", "z", "Z"].map((z, i) => (
              <motion.span key={i} className="absolute" style={{ fontSize: 11 + i * 4 }} animate={{ opacity: [0, 1, 0], x: [0, 8 + i * 6], y: [4, -6 - i * 4] }} transition={{ duration: 2.4, delay: i * 0.6, repeat: Infinity }}>
                {z}
              </motion.span>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
