"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EndScreen, TopBar } from "@/components/lingua/ui";
import { allPhrases, type Phrase } from "@/lib/phrases";
import { findPhrase, recordAnswer, useProgress, type PhraseProgress } from "@/lib/phrases/progress";
import { dealKaruta, maxRead, type Field } from "@/lib/phrases/rounds";
import { dueCards, holdOf, type PhraseSkill } from "@/lib/phrases/schedule";
import { duePhraseIds } from "@/lib/phrases/shelf";
import { Card, Fan, JapaneseFace } from "./Karuta";
import { fieldSize, KarutaGame } from "./KarutaGame";
import { SayStep } from "./SayStep";

type Step = { key: string } & ({ kind: "say"; phrase: Phrase } | { kind: "karuta"; field: Field });

/** As much as fits in about five minutes. The rest waits for the next sitting. */
const MAX_HEAR = 14;
const MAX_SAY = 10;

const weight = (s: Step) => (s.kind === "karuta" ? s.field.read.length : 1);
const sum = (steps: Step[]) => steps.reduce((n, s) => n + weight(s), 0);

function plan({ cards, saved }: PhraseProgress, now: number): Step[] {
  const due = dueCards(cards, now);
  const phrases = (skill: PhraseSkill) => due.filter((d) => d.skill === skill).flatMap((d) => findPhrase(d.phraseId, saved) ?? []);
  const hear = phrases("hear").slice(0, MAX_HEAR);
  const met = Object.keys(cards).flatMap((id) => findPhrase(id, saved) ?? []);
  const pool = met.length > 12 ? met : [...met, ...allPhrases().slice(0, 24)];
  const size = fieldSize();
  const rounds: Step[] = [];
  for (let i = 0; i < hear.length; i += maxRead(size)) rounds.push({ key: `karuta-${i}`, kind: "karuta", field: dealKaruta(hear.slice(i, i + maxRead(size)), pool, { size }) });
  return [...rounds, ...phrases("say").slice(0, MAX_SAY).map((phrase): Step => ({ key: `say-${phrase.id}`, kind: "say", phrase }))];
}

function Round({ start, onAgain }: { start: PhraseProgress; onAgain: () => void }) {
  const [planned] = useState(() => plan(start, Date.now()));
  const [steps, setSteps] = useState(planned);
  const [at, setAt] = useState(0);
  const [part, setPart] = useState(0);
  const { cards } = useProgress();
  const step = steps[at];

  if (!step) return <Finished planned={planned} onAgain={onAgain} />;

  const next = () => {
    setAt(at + 1);
    setPart(0);
  };
  return (
    <div data-focus className="flex min-h-dvh flex-col">
      <TopBar progress={(sum(steps.slice(0, at)) + part * weight(step)) / sum(steps)} backHref="/dashboard/phrases" />
      <p className="px-5 text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">{step.kind === "karuta" ? "Listen" : "Say it from memory"}</p>
      <AnimatePresence mode="wait">
        <motion.section key={step.key} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22, ease: "easeOut" }} className="pb-safe-8 flex flex-1 flex-col px-5 pt-3">
          {step.kind === "karuta" ? (
            <KarutaGame
              field={step.field}
              intro="Take each card as you hear it. You don't have to wait for the end."
              onGrab={({ phraseId, correct, helped, early }) => recordAnswer({ phraseId, skill: "hear", correct, helped, early })}
              onProgress={(done, total) => setPart(done / total)}
              onFinish={next}
            />
          ) : (
            <SayStep
              phrase={step.phrase}
              others={allPhrases().filter((p) => cards[p.id])}
              onDone={({ correct, helped }) => {
                const repeat = step.key.startsWith("again-");
                if (!repeat) recordAnswer({ phraseId: step.phrase.id, skill: "say", correct, helped });
                if (!correct && !repeat) setSteps([...steps, { key: `again-${step.phrase.id}`, kind: "say", phrase: step.phrase }]);
                next();
              }}
            />
          )}
        </motion.section>
      </AnimatePresence>
    </div>
  );
}

function Finished({ planned, onAgain }: { planned: Step[]; onAgain: () => void }) {
  const { cards } = useProgress();
  const [left] = useState(() => duePhraseIds(cards, Date.now()).length);
  const seen = [...new Set(planned.flatMap((s) => (s.kind === "karuta" ? s.field.read : [s.phrase])))];
  // Show off the ones that hold best.
  const best = [...seen].sort((a, b) => (cards[b.id]?.hear?.stability ?? 0) - (cards[a.id]?.hear?.stability ?? 0)).slice(0, 5);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  return (
    <EndScreen
      eyebrow={seen.length ? "Review done" : "Nothing due"}
      title={seen.length ? `${seen.length} ${seen.length === 1 ? "phrase" : "phrases"} refreshed` : "Your phrases are fresh"}
      body={left ? "A few more are ready whenever you are." : seen.length ? "Each one now waits a little longer before it comes back." : "They come back just before you'd forget them. Until then, learn a few more."}
      cta={left && seen.length ? { label: `Review ${left} more`, onClick: onAgain } : { label: "Back to your phrases", href: "/dashboard/phrases" }}
      secondary={{ label: "Play karuta", href: "/dashboard/phrases/karuta" }}
    >
      {best.length > 0 && <Fan width={92} className="mt-2" cards={best.map((p) => <Card key={p.id} front={<JapaneseFace phrase={p} hold={holdOf(cards[p.id])} />} />)} />}
    </EndScreen>
  );
}

export default function ReviewRound() {
  const progress = useProgress();
  const [round, setRound] = useState(0);
  if (!progress.ready) return <div data-focus className="min-h-dvh" />;
  return <Round key={round} start={progress} onAgain={() => setRound(round + 1)} />;
}
