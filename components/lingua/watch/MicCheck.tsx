"use client";

import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { listenJapanese, matchSpoken, type Listening } from "@/lib/speech";
import { splitMora } from "@/lib/speech/kana";
import { haptic } from "@/lib/native/haptics";
import type { Mood } from "./Audience";
import { MicIcon } from "./icons";
import { Squares } from "./Squares";

const GREETING = { text: "こんばんは", reading: "こんばんは", accept: ["今晩は", "こんばんわ"] };
const BEATS = splitMora(GREETING.reading);
const match = (heard: string[]) => matchSpoken(GREETING, heard);
const isGreeting = (heard: string[]) => match(heard).verdict === "match";

/**
 * The first time only: say good evening to the audience. It asks for the
 * microphone, checks that it works, and teaches the squares, all before the
 * film starts.
 */
export function MicCheck({ onDone, onQuiet, onMood }: { onDone: () => void; onQuiet: () => void; onMood: (mood: Mood) => void }) {
  const [mic, setMic] = useState<"off" | "starting" | "listening">("off");
  const [hits, setHits] = useState<boolean[]>([]);
  const [note, setNote] = useState("Before the lights go down, say good evening to your neighbours.");
  const [met, setMet] = useState(false);
  const session = useRef<Listening | null>(null);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(leaving.current);
      session.current?.letGo();
      session.current = null;
    },
    [],
  );

  const speak = async () => {
    if (mic !== "off") return session.current?.stop();
    setMic("starting");
    setHits([]);
    const mine = listenJapanese({
      expect: GREETING.text,
      until: isGreeting,
      onStart: () => setMic("listening"),
      onInterim: (heard) => setHits(match(heard).units.map((u) => u.hit)),
    });
    session.current = mine;
    const result = await mine.result;
    if (session.current !== mine) return;
    setMic("off");
    if (result.ok && isGreeting(result.alternatives)) {
      setHits(BEATS.map(() => true));
      setMet(true);
      haptic("success");
      onMood("cheering");
      // The film's first words shouldn't reach an open microphone.
      await mine.released;
      if (session.current === mine) leaving.current = setTimeout(onDone, 1700);
    } else if (!result.ok && (result.error === "denied" || result.error === "unsupported" || result.error === "network"))
      setNote(result.error === "denied" ? "The microphone is blocked. Allow it in your browser's settings, or carry on without it." : "This browser can't listen to you. Carry on without speaking.");
    else {
      setNote(result.ok ? "Nearly! Once more: kon-ban-wa." : "I didn't hear anything. Tap and say: kon-ban-wa.");
      onMood("yourTurn");
    }
  };

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-center sm:gap-6">
      <div className="space-y-1">
        <h2 className="font-display text-[26px] leading-tight sm:text-3xl">{met ? <span lang="ja" className="font-jp">こんばんは！</span> : "Good evening!"}</h2>
        <p role="status" className="mx-auto max-w-xs text-[15px] leading-snug text-balance text-[#a9bab0]">
          {met ? "They're glad you came. Enjoy the film." : note}
        </p>
      </div>
      <Squares beats={BEATS} printed={BEATS.length} hits={hits} state={mic === "listening" ? "listening" : "live"} />
      <div className="flex flex-col items-center gap-2">
        <motion.button
          type="button"
          onClick={() => void speak()}
          whileTap={{ scale: 0.94 }}
          disabled={met}
          aria-label={mic === "listening" ? "Stop listening" : "Speak"}
          className={`relative grid h-[72px] w-[72px] place-items-center rounded-full bg-shu text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper focus-visible:ring-offset-2 focus-visible:ring-offset-night disabled:bg-forest-500 ${mic === "starting" ? "animate-pulse" : ""}`}
        >
          {mic === "listening" && <motion.span aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-shu" animate={{ scale: [1, 1.5], opacity: [0.7, 0] }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }} />}
          <MicIcon size={34} />
        </motion.button>
        <span className="text-[13px] font-medium">{met ? "You're in" : mic === "listening" ? "Listening…" : "Tap and say it"}</span>
      </div>
      {!met && (
        <button type="button" onClick={onQuiet} className="py-1.5 text-sm text-[#a9bab0] underline-offset-4 hover:text-paper hover:underline">
          I can&apos;t talk right now
        </button>
      )}
    </div>
  );
}
