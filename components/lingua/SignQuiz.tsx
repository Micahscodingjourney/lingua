"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import TraceCard from "./TraceCard";
import { Button, ChoiceGrid, TopBar } from "./ui";
import type { SignPhoto, SignQuestion, WordBox } from "@/lib/lingua/types";

/**
 * Japan in the Wild: a photo of a real sign with one word highlighted.
 * Question types: meaning, reading, find it. After answering, the learner
 * traces the highlighted word once. Boxes are stored as 0..1 fractions.
 */
export default function SignQuiz({ questions, onAnswer }: { questions: SignQuestion[]; onAnswer?: (questionIndex: number, correct: boolean) => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [phase, setPhase] = useState<"ask" | "write">("ask");
  const [charIdx, setCharIdx] = useState(0);
  const [score, setScore] = useState(0);
  const q = questions[i];

  if (!q) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">Japan in the Wild</p>
        <h1 className="font-display text-4xl">
          {score} of {questions.length} signs read
        </h1>
        <p className="text-ink-soft">New photos unlock as you learn more characters.</p>
        <Link href="/dashboard/learn" className="text-forest-700 underline underline-offset-4">
          Back to the path
        </Link>
      </div>
    );
  }

  const target = q.photo.words.find((w) => w.id === q.targetId)!;
  const answer = q.type === "meaning" ? target.meaning : q.type === "reading" ? target.reading : target.id;
  const answered = picked !== null;
  const chars = Array.from(target.text);

  const pick = (value: string) => {
    if (answered) return;
    setPicked(value);
    const ok = value === answer;
    if (ok) setScore((s) => s + 1);
    onAnswer?.(i, ok);
  };

  const nextQuestion = () => {
    setI((n) => n + 1);
    setPicked(null);
    setPhase("ask");
    setCharIdx(0);
  };

  const heading =
    q.type === "meaning" ? "What does the highlighted word mean?" : q.type === "reading" ? "How is the highlighted word read?" : q.prompt;

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar progress={i / questions.length} />
      <AnimatePresence mode="wait">
        <motion.section
          key={`${i}-${phase}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="flex flex-1 flex-col gap-5 px-5 pb-8"
        >
          {phase === "ask" ? (
            <>
              <h2 className="font-display text-[1.65rem] leading-tight">{heading}</h2>
              <SignView
                photo={q.photo}
                highlightId={q.type === "find" ? (answered ? target.id : undefined) : target.id}
                tappable={q.type === "find" && !answered}
                wrongId={q.type === "find" && answered && picked !== answer ? picked ?? undefined : undefined}
                onTap={(w) => pick(w.id)}
              />
              {q.type !== "find" && <ChoiceGrid choices={q.choices} answer={answer} picked={picked} onPick={pick} jp={q.type === "reading"} />}
              {answered && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-white p-4 shadow-card">
                  <p className="font-jp text-2xl" lang="ja">
                    {target.text} <span className="text-base text-ink-soft">{target.reading}</span>
                  </p>
                  <p className="text-ink-soft">{target.meaning}</p>
                </motion.div>
              )}
              <div className="mt-auto flex gap-3">
                {answered && (
                  <>
                    <Button variant="ghost" className="flex-1" onClick={nextQuestion}>
                      Skip
                    </Button>
                    <Button className="flex-1" onClick={() => setPhase("write")}>
                      Write it
                    </Button>
                  </>
                )}
              </div>
              {q.photo.credit && (
                <p className="text-[11px] text-ink-soft">
                  Photo: {q.photo.credit.author} · {q.photo.credit.license}
                </p>
              )}
            </>
          ) : (
            <>
              <h2 className="font-display text-[1.65rem] leading-tight">
                Trace <span className="font-jp">{target.text}</span>
              </h2>
              <div className="flex justify-center gap-2" aria-hidden="true">
                {chars.map((ch, k) => (
                  <span key={k} className={`font-jp text-2xl ${k === charIdx ? "text-forest-700" : k < charIdx ? "text-forest-300" : "text-rule"}`}>
                    {ch}
                  </span>
                ))}
              </div>
              <TraceCard
                key={charIdx}
                char={chars[charIdx]}
                mode="trace"
                onComplete={() => setTimeout(() => (charIdx + 1 < chars.length ? setCharIdx(charIdx + 1) : nextQuestion()), 700)}
              />
              <Button variant="quiet" className="mt-auto" onClick={nextQuestion}>
                Skip writing
              </Button>
            </>
          )}
        </motion.section>
      </AnimatePresence>
    </div>
  );
}

function SignView({
  photo,
  highlightId,
  tappable,
  wrongId,
  onTap,
}: {
  photo: SignPhoto;
  highlightId?: string;
  tappable?: boolean;
  wrongId?: string;
  onTap?: (w: WordBox) => void;
}) {
  return (
    <figure className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-ink shadow-card">
      {photo.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.imageUrl} alt={photo.alt} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <MockSign photo={photo} />
      )}
      {photo.words.map((w) => {
        const on = w.id === highlightId;
        const wrong = w.id === wrongId;
        return (
          <motion.button
            key={w.id}
            type="button"
            disabled={!tappable}
            onClick={() => onTap?.(w)}
            aria-label={tappable ? `Word ${w.text}` : undefined}
            initial={false}
            animate={on ? { boxShadow: ["0 0 0 0px rgba(143,185,161,0.9)", "0 0 0 6px rgba(143,185,161,0)"] } : { boxShadow: "0 0 0 0px rgba(0,0,0,0)" }}
            transition={on ? { duration: 1.4, repeat: Infinity } : undefined}
            className={`absolute rounded-lg border-[3px] ${on ? "border-forest-300" : wrong ? "border-shu" : tappable ? "border-white/40 border-dashed" : "border-transparent"}`}
            style={{ left: `${w.x * 100}%`, top: `${w.y * 100}%`, width: `${w.w * 100}%`, height: `${w.h * 100}%` }}
          />
        );
      })}
      <figcaption className="sr-only">{photo.alt}</figcaption>
    </figure>
  );
}

/** Stand-in for a photo until the Tokyo shoot (Jan to Mar 2027). Styled like a JR station sign. */
function MockSign({ photo }: { photo: SignPhoto }) {
  return (
    <div className="absolute inset-0 bg-gradient-to-b from-[#2b3440] to-[#151b22]">
      <div className="absolute inset-x-[4%] top-[14%] bottom-[22%] rounded-md bg-[#f4c430]" />
      {photo.words.map((w) => (
        <div
          key={w.id}
          className="absolute grid place-items-center font-jp font-semibold text-[#1a1a1a]"
          style={{ left: `${w.x * 100}%`, top: `${w.y * 100}%`, width: `${w.w * 100}%`, height: `${w.h * 100}%`, fontSize: "clamp(2rem, 11vw, 3.4rem)" }}
          lang="ja"
        >
          {w.text}
        </div>
      ))}
      <div className="absolute inset-x-[4%] bottom-[8%] flex justify-between text-[11px] font-semibold tracking-widest text-white/70">
        <span>EXIT</span>
        <span>→</span>
      </div>
    </div>
  );
}
