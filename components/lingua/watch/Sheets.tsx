"use client";

import { useState } from "react";
import type { NewCard } from "@/lib/phrases/progress";
import { playJapanese } from "@/lib/speech";
import { RUNG_NAMES } from "@/lib/lingua/watch/ladder";
import type { Prefs } from "@/lib/lingua/watch/memory";
import type { Knows, Rung, WatchLine, WatchWord } from "@/lib/lingua/watch/types";
import type { LinePlan } from "@/lib/lingua/watch/weave";
import { NO_CAPTIONS, PACES } from "@/lib/lingua/watch/words";
import { PencilIcon, SpeakerIcon } from "./icons";
import { KeepButton } from "./Keep";
import { LineView } from "./Line";
import { NightButton, Segments, Sheet, Switch } from "./parts";

/** Four steps from "met" to "yours". */
export function Steps({ rung, onPaper = false, name = RUNG_NAMES[rung] }: { rung: Rung; onPaper?: boolean; name?: string }) {
  const [mine, ahead] = onPaper ? [rung >= 3 ? "bg-forest-500" : "bg-kin", "bg-rule"] : [rung >= 3 ? "bg-forest-300" : "bg-kin-light", "bg-night-3"];
  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <span aria-hidden="true" className="flex gap-1">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={`h-2 w-2 rounded-full ${n <= rung ? mine : ahead}`} />
        ))}
      </span>
      <span className={`text-[13px] ${onPaper ? "text-ink-soft" : "text-[#a9bab0]"}`}>{name}</span>
    </span>
  );
}

const TEXT_BUTTON = "min-h-10 px-2 text-sm font-medium text-[#a9bab0] underline-offset-4 hover:text-paper hover:underline focus-visible:underline focus-visible:outline-none";

export function WordSheet({ word, rung, card, onKnow, onHearLine, onFix, onClose }: { word: WatchWord; rung: Rung; card: NewCard | null; onKnow: () => void; onHearLine: () => void; onFix?: () => void; onClose: () => void }) {
  return (
    <Sheet title={word.meaning ?? "Word"} onClose={onClose}>
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p lang="ja" className="font-jp text-4xl leading-tight">
            {word.text}
          </p>
          <p lang="ja" className="font-jp mt-1 text-lg text-[#a9bab0]">
            {word.reading ?? word.text}
          </p>
          {word.plain && (
            <p className="mt-0.5 text-[15px] text-[#a9bab0]">
              from{" "}
              <span lang="ja" className="font-jp text-paper">
                {word.base}
              </span>
              {word.plain.meaning && `, ${word.plain.meaning}`}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void playJapanese({ text: word.text })}
          aria-label="Hear the word"
          className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-night-3 bg-night text-paper transition-colors hover:border-forest-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300"
        >
          <SpeakerIcon />
        </button>
      </div>
      {rung > 0 && (
        <div className="mt-3">
          <Steps rung={rung} />
        </div>
      )}
      <div className="mt-5 flex gap-2.5 whitespace-nowrap max-[350px]:gap-2">
        <NightButton quiet className="flex-1 !px-3 max-[350px]:text-[13px]" onClick={onHearLine}>
          Hear the line
        </NightButton>
        {card && <KeepButton card={card} className="flex-[1.35] max-[350px]:text-[13px]" />}
      </div>
      <p className="mt-1.5 flex flex-wrap justify-center gap-x-3">
        {word.base && rung < 4 && (
          <button type="button" onClick={onKnow} className={TEXT_BUTTON}>
            I know this word
          </button>
        )}
        {onFix && (
          <button type="button" onClick={onFix} className={TEXT_BUTTON}>
            Wrong word? Fix the line
          </button>
        )}
      </p>
    </Sheet>
  );
}

/** Subtitles written by ear, or by YouTube, are wrong now and then. */
export function FixSheet({ line, onHear, onSave, onClose }: { line: WatchLine; onHear: () => void; onSave: (text: string) => void; onClose: () => void }) {
  const was = line.words.map((w) => w.text).join("");
  const [text, setText] = useState(was);
  const changed = text.trim() !== was && !!text.trim();
  return (
    <Sheet title="Fix this line" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) onSave(text);
        }}
      >
        <div className="flex items-stretch gap-2.5">
          <textarea
            aria-label="What they really say"
            value={text}
            onChange={(e) => setText(e.target.value.replace(/\n/g, ""))}
            onKeyDown={(e) => {
              // Enter also picks kanji while typing Japanese. Then it isn't meant for us.
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              if (changed) onSave(text);
            }}
            rows={2}
            maxLength={200}
            lang="ja"
            spellCheck={false}
            className="font-jp min-w-0 flex-1 resize-none rounded-2xl border border-night-3 bg-[#fbf8f0] px-4 py-3 text-lg leading-relaxed text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300"
          />
          <button
            type="button"
            onClick={onHear}
            aria-label="Hear the line"
            className="grid w-14 shrink-0 place-items-center rounded-2xl border border-night-3 bg-night text-paper transition-colors hover:border-forest-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300"
          >
            <SpeakerIcon />
          </button>
        </div>
        <p className="mt-2 text-[13px] leading-snug text-[#a9bab0]">Type what you hear. Only you see the change.</p>
        <NightButton submit className="mt-4 w-full" disabled={!changed}>
          Save
        </NightButton>
      </form>
      <p className="mt-1.5 text-center">
        <button type="button" onClick={() => onSave("")} className={TEXT_BUTTON}>
          Nobody says this, take it out
        </button>
      </p>
    </Sheet>
  );
}

export function SettingsSheet({
  prefs,
  speaks,
  rate,
  nudge,
  knows,
  heard,
  youtube,
  onPrefs,
  onRate,
  onNudge,
  onFinish,
  onClose,
}: {
  prefs: Prefs;
  /** False when this browser can't listen at all. */
  speaks: boolean;
  rate: number;
  nudge: number;
  knows: Knows;
  /** Lingua wrote the subtitles by ear. */
  heard: boolean;
  /** It plays in YouTube's own player, which can show subtitles too. */
  youtube: boolean;
  onPrefs: (patch: Partial<Prefs>) => void;
  onRate: (rate: number) => void;
  onNudge: (nudge: number) => void;
  onFinish: () => void;
  onClose: () => void;
}) {
  const row = "flex items-center justify-between gap-4 border-t border-night-3 py-3.5";
  return (
    <Sheet title="How you watch" onClose={onClose}>
      <Segments label="Pace" value={prefs.pace} options={PACES.map(({ value, label }) => ({ value, label }))} onChange={(pace) => onPrefs({ pace })} />
      <p className="mt-2 mb-4 text-sm leading-snug text-[#a9bab0]">{PACES.find((p) => p.value === prefs.pace)!.body}</p>

      <div className={row}>
        <span className="text-[15px] font-semibold">Say words out loud</span>
        <Switch label="Say words out loud" on={!prefs.quiet && speaks} disabled={!speaks} onChange={(on) => onPrefs({ quiet: !on })} />
      </div>
      <div className={row}>
        <span className="text-[15px] font-semibold">Readings over kanji</span>
        <div className="w-52">
          <Segments
            label="Readings over kanji"
            value={prefs.furigana}
            options={[
              { value: "none", label: "None" },
              { value: "unknown", label: "New" },
              { value: "all", label: "All" },
            ]}
            onChange={(furigana) => onPrefs({ furigana })}
          />
        </div>
      </div>
      <div className={`${row} flex-wrap`}>
        <span className="text-[15px] font-semibold">English on</span>
        <div className="w-72 max-w-full">
          <Segments
            label="English on"
            value={String(knows)}
            options={[
              { value: "0", label: "New words" },
              { value: "1", label: "Less common" },
              { value: "2", label: "Rare" },
            ]}
            onChange={(k) => onPrefs({ knows: Number(k) as Knows })}
          />
        </div>
      </div>
      <div className={row}>
        <span className="text-[15px] font-semibold">Speed</span>
        <div className="w-52">
          <Segments
            label="Speed"
            value={String(rate)}
            options={[
              { value: "0.75", label: "Slower" },
              { value: "1", label: "Normal" },
            ]}
            onChange={(r) => onRate(Number(r))}
          />
        </div>
      </div>
      <div className={row}>
        <span>
          <span className="block text-[15px] font-semibold">Subtitle timing</span>
          <span className="block text-[13px] leading-snug text-[#a9bab0]">{nudge === 0 ? (heard ? "Written by ear, so it can be a little off" : "In step with the video") : `${Math.abs(nudge / 1000)} s ${nudge > 0 ? "later" : "earlier"}`}</span>
        </span>
        <div className="flex gap-2">
          {[
            { by: -250, label: "Earlier" },
            { by: 250, label: "Later" },
          ].map((n) => (
            <button key={n.label} type="button" onClick={() => onNudge(nudge + n.by)} className="min-h-10 rounded-full border border-night-3 bg-night px-4 text-sm font-semibold text-paper transition-colors hover:border-forest-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300">
              {n.label}
            </button>
          ))}
        </div>
      </div>
      {youtube && <p className="border-t border-night-3 py-3.5 text-[13px] leading-snug text-[#a9bab0]">{NO_CAPTIONS}</p>}
      <NightButton quiet className="mt-3 w-full" onClick={onFinish}>
        Finish here
      </NightButton>
    </Sheet>
  );
}

const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/** Every line so far, to go back to. What comes next stays a surprise. */
export function ScriptList({ lines, plans, upTo, current, done, furigana, onJump, onFix }: { lines: readonly WatchLine[]; plans: readonly LinePlan[]; upTo: number; current: number; done: ReadonlySet<number>; furigana: Prefs["furigana"]; onJump: (i: number) => void; onFix?: (i: number) => void }) {
  return (
    <ol className="flex flex-col">
      {lines.slice(0, upTo + 1).map((line, i) => {
        const shown = i < current || done.has(i);
        // Taken out by the learner.
        if (shown && !line.words.length) return null;
        return (
          <li key={line.start} className={`group flex items-start rounded-xl transition-colors hover:bg-night-3/60 ${i === current ? "bg-night-3/50" : ""}`}>
            <button
              type="button"
              onClick={() => onJump(i)}
              aria-current={i === current || undefined}
              className="flex min-w-0 flex-1 items-baseline gap-3 rounded-xl px-3 pb-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300"
            >
              <span className="w-9 shrink-0 text-right text-xs tabular-nums text-[#8fa197]">{clock(line.start)}</span>
              {shown ? (
                <LineView line={line} plan={plans[i]} look="past" over furigana={furigana} />
              ) : (
                // The line that is on now is shown big. Don't give its words away here.
                <span className="pt-3 pb-1 text-sm text-[#8fa197]">On now</span>
              )}
            </button>
            {onFix && shown && (
              <button
                type="button"
                onClick={() => onFix(i)}
                aria-label={`Fix the line at ${clock(line.start)}`}
                className="mt-1.5 mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#8fa197] transition-[color,opacity] hover:text-paper focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
              >
                <PencilIcon size={17} />
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
