"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import GlyphSequence from "./GlyphSequence";
import PhotoStage from "./PhotoStage";
import { Button, ChoiceGrid, TopBar } from "./ui";
import type { SignLevel, SignQuestion } from "@/lib/lingua/types";

/**
 * Japan in the Wild: a real-world photo (sign, menu, packaging). For meaning
 * and reading questions the photo glides in to the word and dims the rest;
 * find-it shows the whole photo. Question types: meaning, reading, find it. After answering, the learner
 * traces the highlighted word once. Boxes are stored as 0..1 fractions.
 */
export default function SignQuiz({ questions, onAnswer }: { questions: SignQuestion[]; onAnswer?: (questionIndex: number, correct: boolean) => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [phase, setPhase] = useState<"ask" | "write">("ask");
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
        <Link href="/dashboard/signs/share" className="text-sm text-ink-soft underline underline-offset-4">
          Seen Japanese out in the world? Share a photo
        </Link>
      </div>
    );
  }

  const target = q.photo.words.find((w) => w.id === q.targetId)!;
  const level = q.level ?? 1;
  // Level 3 asks every photo as find-it: the learner spots the word in the whole scene.
  const type = level === 3 ? "find" : q.type;
  const answer = type === "meaning" ? target.meaning : type === "reading" ? target.reading : target.id;
  const answered = picked !== null;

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
  };

  const heading =
    type === "meaning"
      ? "What does the highlighted word mean?"
      : type === "reading"
        ? "How is the highlighted word read?"
        : q.type === "find"
          ? q.prompt
          : `Find ${target.text} in the photo`;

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
              <div className="flex flex-col gap-1">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500" data-testid="sign-level">
                  {LEVEL_LABEL[level]}
                </p>
                <h2 className="font-display text-[1.65rem] leading-tight">{heading}</h2>
              </div>
              <PhotoStage
                photo={q.photo}
                focusId={type === "find" ? undefined : target.id}
                context={level === 2}
                highlightId={type === "find" && answered ? target.id : undefined}
                tappable={type === "find" && !answered}
                wrongId={type === "find" && answered && picked !== answer ? picked ?? undefined : undefined}
                onTap={(w) => pick(w.id)}
              />
              {q.type !== "find" && type !== "find" && <ChoiceGrid choices={q.choices} answer={answer} picked={picked} onPick={pick} jp={type === "reading"} />}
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
              <GlyphSequence text={target.text} mode="trace" onComplete={() => setTimeout(nextQuestion, 700)} />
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

const LEVEL_LABEL: Record<SignLevel, string> = { 1: "Focus", 2: "In context", 3: "Find it" };
