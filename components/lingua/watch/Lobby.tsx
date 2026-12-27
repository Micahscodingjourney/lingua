"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import type { Prefs } from "@/lib/lingua/watch/memory";
import type { Show, ShowState } from "@/lib/lingua/watch/show";
import type { Cannot } from "@/lib/lingua/watch/ear";
import type { Fit } from "@/lib/lingua/watch/fit";
import { SLOW_RATE } from "@/lib/lingua/watch/theater";
import { ADULTS_ONLY, CANNOT_LISTEN, fitText, isFast, PACES, troubleText, wayOut } from "@/lib/lingua/watch/words";
import { BubbleIcon, EyeIcon, MicIcon, MicOffIcon, ReelIcon } from "./icons";
import { NightButton } from "./parts";
import { ScriptPaste } from "./ScriptPaste";
import { ScriptTrouble } from "./Trouble";

const ICON = { watch: EyeIcon, join: BubbleIcon, speak: MicIcon };
const HOW_LONG = "Copying it takes about ten seconds on a computer, and then it's saved for your phone too.";
const minutes = (ms: number) => (ms < 60_000 ? "Under a minute" : `${Math.round(ms / 60_000)} min`);

/** Tonight's ticket. The stub tears off when the film starts. */
export function Ticket({ title, channel, durationMs, fit = null, torn = false }: { title: string; channel: string; durationMs: number | null; fit?: Fit | null; torn?: boolean }) {
  const still = useReducedMotion();
  return (
    <div className="flex text-ink drop-shadow-[0_18px_24px_rgb(0_0_0/0.45)]">
      <div className="ticket-main min-w-0 flex-1 rounded-l-2xl bg-[#fbf8f0] py-3.5 pr-4 pl-5 short:py-2.5">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-shu uppercase">
          Now showing <span lang="ja" className="font-jp tracking-normal">上映中</span>
        </p>
        <h1 className="mt-1 line-clamp-2 font-display text-[21px] leading-[1.15] text-pretty [@media(max-height:700px)]:line-clamp-1 short:text-lg" lang={/[ぁ-んァ-ヶ一-龠]/.test(title) ? "ja" : undefined}>
          {title || <span className="inline-block h-6 w-44 max-w-full animate-pulse rounded bg-paper-2" />}
        </h1>
        <p className="mt-1 truncate text-[13px] text-ink-soft">{[channel, durationMs ? minutes(durationMs) : ""].filter(Boolean).join(" · ") || " "}</p>
        {fit && (
          <motion.p initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} className="mt-0.5 truncate text-[13px] font-semibold text-forest-700">
            {fitText(fit)}
          </motion.p>
        )}
      </div>
      <motion.div
        className="ticket-stub relative grid w-[68px] shrink-0 place-items-center rounded-r-2xl bg-[#fbf8f0]"
        style={{ originX: 0, originY: 1 }}
        animate={torn ? { rotate: still ? 0 : 24, x: still ? 0 : 46, y: still ? 0 : 130, opacity: 0 } : { rotate: 0, x: 0, y: 0, opacity: 1 }}
        transition={{ duration: 0.55, ease: [0.5, 0, 0.8, 0.5] }}
      >
        <span aria-hidden="true" className="absolute inset-y-3 left-0 border-l-2 border-dashed border-rule" />
        <span aria-hidden="true" lang="ja" className="font-jp rounded-md border-2 border-shu/75 px-1 py-1.5 text-[17px] leading-none font-semibold text-shu [writing-mode:vertical-rl]">
          入場券
        </span>
      </motion.div>
    </div>
  );
}

export function Lobby({
  show,
  state,
  fit,
  rate,
  prefs,
  cannot,
  torn,
  onPrefs,
  onStart,
}: {
  show: Show;
  state: ShowState;
  /** Null while there is too little of the script to tell, and for our own scenes. */
  fit: Fit | null;
  rate: number;
  prefs: Prefs;
  cannot: Cannot | null;
  /** Start was pressed. */
  torn: boolean;
  onPrefs: (patch: Partial<Prefs>) => void;
  onStart: () => void;
}) {
  const [pasting, setPasting] = useState(false);
  const missing = state.script === "missing";
  const ready = state.script === "ready";
  const pace = PACES.find((p) => p.value === prefs.pace)!;
  const speaking = !prefs.quiet && !cannot;

  // Bringing the words is work, so only ask for it when nothing else helps.
  const needsWords = missing && (!state.trouble || wayOut(state.trouble) === "paste");
  if (needsWords || pasting)
    return (
      <div className="mx-auto max-w-lg px-5 pt-5 pb-safe-8 roomy:max-w-4xl">
        <h2 className="font-display text-2xl">Bring the words</h2>
        <ScriptPaste
          videoId={show.id}
          intro={!needsWords ? HOW_LONG : state.trouble ? troubleText(state.trouble) : `This video needs its transcript. ${HOW_LONG}`}
          onScript={(lines) => {
            setPasting(false);
            void show.useScript(lines);
          }}
          onBack={needsWords ? undefined : () => setPasting(false)}
        />
      </div>
    );
  if (state.script === "adults")
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 px-8 text-center">
        <div>
          <h2 className="font-display text-2xl text-balance">Shall Lingua write the subtitles?</h2>
          <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-balance text-[#a9bab0]">{ADULTS_ONLY}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <NightButton onClick={() => show.confirmAdult()}>I&apos;m 18 or older</NightButton>
          <NightButton quiet onClick={() => setPasting(true)}>
            Paste a transcript
          </NightButton>
        </div>
      </div>
    );
  if (missing) return <ScriptTrouble code={state.trouble!} onRetry={() => show.retry()} onPaste={() => setPasting(true)} className="h-full px-8" />;

  return (
    <div className="mx-auto flex h-full max-w-lg flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 pt-4 pb-3 sm:gap-5 sm:pt-6 short:gap-2.5 short:pt-2">
        <Ticket title={state.title} channel={state.channel} durationMs={state.durationMs} fit={fit} torn={torn} />

        <div>
          <div role="radiogroup" aria-label="How do you want to watch?" className="grid grid-cols-3 gap-2">
            {PACES.map((p) => {
              const PaceIcon = ICON[p.value];
              const on = p.value === prefs.pace;
              return (
                <button
                  key={p.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onPrefs({ pace: p.value })}
                  className={`flex flex-col items-center gap-1 rounded-2xl border px-2 py-2.5 text-[13px] short:py-1.5 font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300 ${
                    on ? "border-forest-300 bg-forest-700 text-white" : "border-night-3 bg-night-2 text-[#a9bab0] hover:text-paper"
                  }`}
                >
                  <PaceIcon size={21} />
                  {p.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 min-h-10 text-center text-sm leading-snug text-balance text-[#a9bab0]">
            {prefs.pace !== "watch" && !speaking ? (cannot ? CANNOT_LISTEN[cannot] : "Microphone off: you'll pick each word from four. Good for the train.") : pace.body}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-col px-5 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="flex gap-2.5">
          {prefs.pace !== "watch" && (
            <button
              type="button"
              role="switch"
              aria-checked={speaking}
              aria-label="Say the words out loud"
              title={speaking ? "You'll say the words out loud" : "You'll pick from four words"}
              disabled={cannot === "unsupported"}
              onClick={() => onPrefs({ quiet: speaking })}
              className={`grid h-13 w-13 shrink-0 place-items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300 disabled:opacity-50 ${speaking ? "border-shu bg-shu text-white" : "border-night-3 bg-night-2 text-[#a9bab0] hover:text-paper"}`}
            >
              {speaking ? <MicIcon size={24} /> : <MicOffIcon size={24} />}
            </button>
          )}
          <NightButton onClick={onStart} disabled={!ready || torn} className="flex-1">
            {ready ? (
              "Start the film"
            ) : (
              <>
                <ReelIcon spin size={20} />
                {state.heard ? "Listening to the first minute…" : "Getting the words ready…"}
              </>
            )}
          </NightButton>
          {fit && isFast(fit) && (
            <button
              type="button"
              role="switch"
              aria-checked={rate === SLOW_RATE}
              aria-label="Play it slower"
              title="They talk fast. Play it slower."
              onClick={() => show.theater.setRate(rate === SLOW_RATE ? 1 : SLOW_RATE)}
              className={`grid h-13 w-13 shrink-0 place-items-center rounded-full border text-[13px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300 ${rate === SLOW_RATE ? "border-kin-light bg-kin-light text-night" : "border-night-3 bg-night-2 text-[#a9bab0] hover:text-paper"}`}
            >
              {SLOW_RATE}×
            </button>
          )}
        </div>
        {state.heard && (
          <button type="button" onClick={() => setPasting(true)} className="mt-1 py-1.5 text-[13px] text-[#a9bab0] underline-offset-4 hover:text-paper hover:underline">
            I have the transcript
          </button>
        )}
      </div>
    </div>
  );
}
