"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import GlyphSequence from "./GlyphSequence";
import { Button, ChoiceGrid, EndScreen, GradeStamp, TopBar } from "./ui";
import { CHARACTERS, readChoices } from "@/lib/lingua/mock";
import type { ReviewItem, ReviewOutcome, ReviewRating, TraceResult } from "@/lib/lingua/types";

const RATINGS: { value: ReviewRating; label: string }[] = [
  { value: 1, label: "Again" },
  { value: 2, label: "Hard" },
  { value: 3, label: "Good" },
  { value: 4, label: "Easy" },
];

function suggest(trace: TraceResult | null, readOk: boolean | null): ReviewRating {
  if (trace) return trace.grade === "clean" ? 4 : trace.grade === "pass" ? 3 : 1;
  return readOk ? 3 : 1;
}

/**
 * SRS review queue. Items alternate blind writing and reading so the two skills
 * decay and recover on their own schedules. Each answer suggests an FSRS rating
 * the learner can override; onRate is where the backend records it.
 */
export default function ReviewSession({ queue, onRate }: { queue: ReviewItem[]; onRate?: (o: ReviewOutcome) => void }) {
  const [i, setI] = useState(0);
  const [trace, setTrace] = useState<TraceResult | null>(null);
  const [readOk, setReadOk] = useState<boolean | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const item = queue[i];
  const pool = useMemo(() => Object.values(CHARACTERS), []);
  const q = useMemo(() => (item ? readChoices(item.character, pool) : null), [item, pool]);

  if (!item) {
    return (
      <EndScreen
        glyph="済"
        eyebrow={queue.length ? `${queue.length} reviewed` : "Nothing due"}
        title="All reviews done"
        body="Your memory is fresh for today. Keep the streak going with something new."
        cta={{ href: "/dashboard/learn", label: "Learn something new" }}
        secondary={{ href: "/dashboard", label: "Back home" }}
      />
    );
  }

  const answered = item.kind === "write" ? trace !== null : readOk !== null;
  const suggested = suggest(trace, readOk);
  const c = item.character;

  const rate = (rating: ReviewRating) => {
    onRate?.({ cardId: item.cardId, kind: item.kind, rating, trace: trace ?? undefined });
    setTrace(null);
    setReadOk(null);
    setPicked(null);
    setI((n) => n + 1);
  };

  return (
    <div data-focus className="flex min-h-dvh flex-col">
      <TopBar progress={i / queue.length} count={`${i + 1} / ${queue.length}`} />
      <p className="px-5 text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">
        {item.kind === "write" ? "Write from memory" : "Read"}
      </p>
      <AnimatePresence mode="wait">
        <motion.section
          key={item.cardId}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className="flex flex-1 flex-col gap-5 px-5 pt-4 pb-8"
        >
          {item.kind === "write" ? (
            <>
              <h2 className="font-display text-[1.65rem] leading-tight">
                Write <span className="text-forest-700">“{c.script === "kanji" ? c.meaning : c.romaji}”</span>
                {c.script !== "kanji" && <span className="text-ink-soft"> in {c.script}</span>}
              </h2>
              <GlyphSequence text={c.char} mode="blind" onComplete={setTrace} />
              <div className="flex min-h-12 items-center justify-center">{trace && <GradeStamp grade={trace.grade} score={trace.score} />}</div>
            </>
          ) : (
            q && (
              <>
                <div className="flex flex-1 flex-col items-center justify-center gap-4">
                  <p className="text-ink-soft">{q.prompt === "reading" ? "How is this read?" : "What does this mean?"}</p>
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
                    setReadOk(p === q.answer);
                  }}
                />
              </>
            )
          )}

          <div className="mt-auto pb-safe">
            {answered ? (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-4 gap-2">
                {RATINGS.map((r) => (
                  <Button key={r.value} variant={r.value === suggested ? "primary" : "ghost"} className="px-2" onClick={() => rate(r.value)}>
                    {r.label}
                  </Button>
                ))}
              </motion.div>
            ) : (
              <Button variant="quiet" className="w-full" onClick={() => {
                  if (item.kind === "write") return rate(1);
                  setPicked("");
                  setReadOk(false);
                }}>
                I don&apos;t remember
              </Button>
            )}
          </div>
        </motion.section>
      </AnimatePresence>
    </div>
  );
}
