"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EndScreen, TopBar } from "@/components/lingua/ui";
import { allPhrases, getDeck, type Deck, type Phrase } from "@/lib/phrases";
import { echoIn } from "@/lib/phrases/echoes";
import { recordAnswer, useProgress, type PhraseProgress } from "@/lib/phrases/progress";
import { dealKaruta, nextPhrases, type Field } from "@/lib/phrases/rounds";
import { counts, holdOf, type PhraseCards } from "@/lib/phrases/schedule";
import { mineDeck } from "@/lib/phrases/shelf";
import { Card, Fan, JapaneseFace } from "./Karuta";
import { fieldSize, KarutaGame } from "./KarutaGame";
import { MeetStep } from "./MeetStep";
import { SayStep } from "./SayStep";
import { warmUp } from "./useVoice";

type Step = { key: string } & ({ kind: "meet" | "say"; phrase: Phrase } | { kind: "karuta"; field: Field });

/** Karuta takes as long as the phrases it calls, so the bar moves with each one. */
const weight = (s: Step) => (s.kind === "karuta" ? s.field.read.length : 1);
const sum = (steps: Step[]) => steps.reduce((n, s) => n + weight(s), 0);

const LABEL = { meet: "New phrase", karuta: "Karuta", say: "Say it from memory" } as const;

/** Phrases met before, the shakiest first, to mix in with new ones. */
function old(cards: PhraseCards, not: Phrase[]): Phrase[] {
  return allPhrases()
    .filter((p) => cards[p.id]?.hear && !not.includes(p))
    .sort((a, b) => cards[a.id].hear!.due - cards[b.id].hear!.due);
}

function plan(deck: Deck, { cards }: PhraseProgress): { fresh: Phrase[]; steps: Step[] } {
  const fresh = nextPhrases(deck.phrases, cards);
  if (!fresh.length) return { fresh, steps: [] };
  const known = old(cards, fresh);
  const field = dealKaruta([...fresh, ...known.slice(0, 2)], known.length > 6 ? known : [...deck.phrases, ...allPhrases().slice(0, 24)], { size: fieldSize() });
  return {
    fresh,
    steps: [
      ...fresh.map((phrase): Step => ({ key: `meet-${phrase.id}`, kind: "meet", phrase })),
      { key: "karuta", kind: "karuta", field },
      ...fresh.map((phrase): Step => ({ key: `say-${phrase.id}`, kind: "say", phrase })),
    ],
  };
}

/** Meet up to four phrases, find them by ear, then say them from memory. About four minutes. */
function Round({ deck, start, onAgain }: { deck: Deck; start: PhraseProgress; onAgain: () => void }) {
  const [{ fresh, steps: planned }] = useState(() => plan(deck, start));
  const [steps, setSteps] = useState(planned);
  const [at, setAt] = useState(0);
  /** How far into the current step, 0 to 1. */
  const [part, setPart] = useState(0);
  const { cards } = useProgress();
  const back = `/dashboard/phrases/${deck.id}`;
  const step = steps[at];

  useEffect(() => warmUp(fresh.map((p) => p.id)), [fresh]);

  if (!step) {
    const left = nextPhrases(deck.phrases, cards).length;
    const talk = deck.dialogue.lines.length > 0;
    return (
      <EndScreen
        eyebrow={fresh.length ? deck.title : "All met"}
        title={fresh.length ? (left ? `${fresh.length} new cards are yours` : "That's the whole deck") : "You've met this whole deck"}
        body={
          !left && talk
            ? "Now use them. There's a conversation waiting that needs these phrases."
            : fresh.length
              ? "They'll come back in about ten minutes, then tomorrow, then less and less often."
              : "They come back for review just before you'd forget them."
        }
        cta={left ? { label: `Learn ${left} more`, onClick: onAgain } : talk ? { label: "Have the conversation", href: `${back}/talk` } : { label: "Back to your phrases", href: "/dashboard/phrases" }}
        secondary={{ label: "See the deck", href: back }}
      >
        {fresh.length > 0 && <Fan width={96} className="mt-2" cards={fresh.map((p) => <Card key={p.id} front={<JapaneseFace phrase={p} hold={holdOf(cards[p.id])} />} />)} />}
      </EndScreen>
    );
  }

  const next = () => {
    setAt(at + 1);
    setPart(0);
  };
  return (
    <div data-focus className="flex min-h-dvh flex-col">
      <TopBar progress={(sum(steps.slice(0, at)) + part * weight(step)) / sum(steps)} backHref={back} />
      <p className="px-5 text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">{LABEL[step.kind]}</p>
      <AnimatePresence mode="wait">
        <motion.section key={step.key} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22, ease: "easeOut" }} className="pb-safe-8 flex flex-1 flex-col px-5 pt-3">
          {step.kind === "meet" && <MeetStep phrase={step.phrase} echo={echoIn(step.phrase, (id) => holdOf(start.cards[id]) !== "new")} onDone={next} />}
          {step.kind === "karuta" && (
            <KarutaGame
              field={step.field}
              intro="Listen, then take the card that matches. You don't have to wait for the end."
              onGrab={({ phraseId, correct, helped, early }) => {
                if (counts(cards[phraseId]?.hear, Date.now())) recordAnswer({ phraseId, skill: "hear", correct, helped, early });
              }}
              onProgress={(done, total) => setPart(done / total)}
              onFinish={next}
            />
          )}
          {step.kind === "say" && (
            <SayStep
              phrase={step.phrase}
              others={deck.phrases.filter((p) => p !== step.phrase)}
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

export default function LearnRound({ deckId }: { deckId: string }) {
  const progress = useProgress();
  const [round, setRound] = useState(0);
  if (!progress.ready) return <div data-focus className="min-h-dvh" />;
  const deck = getDeck(deckId) ?? mineDeck(progress.saved);
  return <Round key={round} deck={deck} start={progress} onAgain={() => setRound(round + 1)} />;
}
