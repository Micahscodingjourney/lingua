"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import GlyphSequence from "./GlyphSequence";
import { Button, ChoiceGrid, GradeStamp, StepLabel, TopBar } from "./ui";
import { readChoices } from "@/lib/lingua/mock";
import type { CharacterItem, ModuleSummary, TraceResult } from "@/lib/lingua/types";

type Step = 0 | 1 | 2 | 3 | 4; // see, watch, trace, blind, read
const STEP_NAMES = ["See it", "Watch it", "Trace it", "Write it blind", "Read it"] as const;

export interface CharacterLessonResult {
  characterId: string;
  trace?: TraceResult;
  blind?: TraceResult;
  readCorrect: boolean;
}

/**
 * The five-step loop for every character in a module:
 * see → watch → trace → write blind → read. Characters then enter the SRS queue
 * (the caller persists results via onFinish).
 */
export default function LessonLoop({
  module,
  onFinish,
}: {
  module: ModuleSummary;
  onFinish?: (results: CharacterLessonResult[]) => void;
}) {
  const chars = module.characters;
  const [ci, setCi] = useState(0);
  const [step, setStep] = useState<Step>(0);
  const [results, setResults] = useState<CharacterLessonResult[]>([]);
  const [done, setDone] = useState(false);
  const current = chars[ci];
  const [draft, setDraft] = useState<CharacterLessonResult>({ characterId: current.id, readCorrect: false });

  const progress = (ci * 5 + step) / (chars.length * 5);

  const next = () => {
    if (step < 4) {
      setStep((s) => (s + 1) as Step);
      return;
    }
    const all = [...results, draft];
    setResults(all);
    if (ci + 1 < chars.length) {
      setCi(ci + 1);
      setStep(0);
      setDraft({ characterId: chars[ci + 1].id, readCorrect: false });
    } else {
      setDone(true);
      onFinish?.(all);
    }
  };

  if (done) return <LessonSummary module={module} results={results} />;

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar progress={progress} backHref="/dashboard/learn" />
      <AnimatePresence mode="wait">
        <motion.section
          key={`${ci}-${step}`}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="flex flex-1 flex-col gap-5 px-5 pb-8"
        >
          <StepLabel n={step + 1} label={STEP_NAMES[step]} />
          {step === 0 && <SeeStep c={current} onNext={next} />}
          {step === 1 && <WatchStep c={current} onNext={next} />}
          {step === 2 && <WriteStep c={current} mode="trace" onResult={(r) => setDraft((d) => ({ ...d, trace: r }))} onNext={next} />}
          {step === 3 && <WriteStep c={current} mode="blind" onResult={(r) => setDraft((d) => ({ ...d, blind: r }))} onNext={next} />}
          {step === 4 && <ReadStep c={current} pool={chars} onAnswer={(ok) => setDraft((d) => ({ ...d, readCorrect: ok }))} onNext={next} />}
        </motion.section>
      </AnimatePresence>
    </div>
  );
}

/* ---------- steps ---------- */

function Readings({ c }: { c: CharacterItem }) {
  if (c.script !== "kanji") return <p className="font-display text-3xl text-forest-700">{c.romaji}</p>;
  return (
    <dl className="grid grid-cols-2 gap-3 text-left">
      <div className="rounded-xl bg-paper-2 p-3">
        <dt className="text-[11px] font-semibold uppercase tracking-widest text-ink-soft">On&apos;yomi</dt>
        <dd className="font-jp text-xl">{c.onyomi?.join("・") || "—"}</dd>
      </div>
      <div className="rounded-xl bg-paper-2 p-3">
        <dt className="text-[11px] font-semibold uppercase tracking-widest text-ink-soft">Kun&apos;yomi</dt>
        <dd className="font-jp text-xl">{c.kunyomi?.join("・") || "—"}</dd>
      </div>
    </dl>
  );
}

function SeeStep({ c, onNext }: { c: CharacterItem; onNext: () => void }) {
  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <motion.span
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="font-jp text-[9.5rem] leading-none text-ink"
          lang="ja"
        >
          {c.char}
        </motion.span>
        {c.meaning && <p className="font-display text-3xl">{c.meaning}</p>}
        <div className="w-full max-w-xs">
          <Readings c={c} />
        </div>
        {c.mnemonic && <p className="max-w-xs text-[15px] leading-relaxed text-ink-soft">{c.mnemonic}</p>}
        {c.examples && c.examples.length > 0 && (
          <ul className="w-full max-w-xs divide-y divide-rule rounded-2xl border border-rule bg-white text-left">
            {c.examples.map((e) => (
              <li key={e.word} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                <span className="font-jp text-lg" lang="ja">
                  {e.word} <span className="text-sm text-ink-soft">{e.reading}</span>
                </span>
                <span className="text-sm text-ink-soft">{e.meaning}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Button onClick={onNext}>Watch the strokes</Button>
    </>
  );
}

function WatchStep({ c, onNext }: { c: CharacterItem; onNext: () => void }) {
  const [watched, setWatched] = useState(false);
  const [replay, setReplay] = useState(0);
  return (
    <>
      <Prompt title={`Stroke order for ${c.char}`} sub={c.strokeCount ? `${c.strokeCount} strokes` : undefined} />
      <GlyphSequence text={c.char} mode="watch" replayKey={replay} onWatched={() => setWatched(true)} />
      <div className="mt-auto flex gap-3">
        <Button variant="ghost" className="flex-1" onClick={() => setReplay((r) => r + 1)}>
          Replay
        </Button>
        <Button className="flex-1" disabled={!watched} onClick={onNext}>
          Trace it
        </Button>
      </div>
    </>
  );
}

function WriteStep({
  c,
  mode,
  onResult,
  onNext,
}: {
  c: CharacterItem;
  mode: "trace" | "blind";
  onResult: (r: TraceResult) => void;
  onNext: () => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<TraceResult | null>(null);
  const [stroke, setStroke] = useState(0);
  const [total, setTotal] = useState<number | null>(null);

  const retry = () => {
    setResult(null);
    setStroke(0);
    setAttempt((a) => a + 1);
  };

  return (
    <>
      <Prompt
        title={mode === "trace" ? `Trace ${c.char} over the guide` : `Write “${c.romaji ?? c.meaning}” from memory`}
        sub={total ? `Stroke ${Math.min(stroke + 1, total)} of ${total}` : " "}
      />
      <GlyphSequence
        text={c.char}
        mode={mode}
        replayKey={attempt}
        onStroke={(p) => {
          setTotal(p.totalStrokes);
          if (p.correct) setStroke(p.strokeNum + 1);
        }}
        onComplete={(r) => {
          setResult(r);
          onResult(r);
        }}
      />
      <div className="flex min-h-12 items-center justify-center">
        {result && <GradeStamp grade={result.grade} score={result.score} />}
      </div>
      <div className="mt-auto flex gap-3">
        <Button variant="ghost" className="flex-1" onClick={retry}>
          Restart
        </Button>
        <Button className="flex-1" disabled={!result || result.grade === "repeat"} onClick={onNext}>
          {mode === "trace" ? "Now without the guide" : "Read it"}
        </Button>
      </div>
    </>
  );
}

function ReadStep({ c, pool, onAnswer, onNext }: { c: CharacterItem; pool: CharacterItem[]; onAnswer: (ok: boolean) => void; onNext: () => void }) {
  const q = useMemo(() => readChoices(c, pool), [c, pool]);
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center gap-6">
        <p className="text-center text-ink-soft">{q.prompt === "reading" ? "How is this read?" : "What does this mean?"}</p>
        <span className="font-jp text-[8rem] leading-none" lang="ja">
          {c.char}
        </span>
      </div>
      <ChoiceGrid
        choices={q.choices}
        answer={q.answer}
        picked={picked}
        onPick={(p) => {
          setPicked(p);
          onAnswer(p === q.answer);
        }}
      />
      <Button disabled={picked == null} onClick={onNext}>
        Continue
      </Button>
    </>
  );
}

function Prompt({ title, sub }: { title: string; sub?: string }) {
  return (
    <div>
      <h2 className="font-display text-[1.65rem] leading-tight">{title}</h2>
      {sub && <p className="mt-1 text-sm text-ink-soft">{sub}</p>}
    </div>
  );
}

/* ---------- summary ---------- */

function LessonSummary({ module, results }: { module: ModuleSummary; results: CharacterLessonResult[] }) {
  const xp = results.reduce((sum, r) => sum + 5 + (r.blind?.grade === "clean" ? 5 : 0) + (r.readCorrect ? 2 : 0), 0);
  return (
    <div className="flex min-h-dvh flex-col gap-6 px-5 py-10">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">Module complete</p>
      <h1 className="font-display text-4xl leading-tight">{module.title}</h1>
      <p className="text-ink-soft">These characters now join your review queue. Reviews alternate writing and reading.</p>
      <ul className="grid grid-cols-5 gap-2">
        {results.map((r) => {
          const c = module.characters.find((x) => x.id === r.characterId)!;
          const g = r.blind?.grade ?? "repeat";
          const ring = g === "clean" ? "ring-kin" : g === "pass" ? "ring-forest-300" : "ring-shu/50";
          return (
            <li key={r.characterId} className={`grid aspect-square place-items-center rounded-xl bg-white ring-2 ${ring}`}>
              <span className="font-jp text-3xl" lang="ja">
                {c.char}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="rounded-2xl bg-forest-700 p-5 text-white">
        <p className="text-sm opacity-80">Earned</p>
        <p className="font-display text-4xl">+{xp} XP</p>
      </div>
      <Link
        href="/dashboard/learn"
        className="mt-auto grid min-h-12 place-items-center rounded-full bg-forest-700 px-6 text-[15px] font-semibold text-white hover:bg-forest-900"
      >
        Back to the path
      </Link>
    </div>
  );
}
