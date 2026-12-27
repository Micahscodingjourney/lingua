"use client";

import { useId, useState } from "react";
import { motion } from "framer-motion";
import type { Phrase } from "@/lib/phrases";
import { tilesFor } from "@/lib/phrases/rounds";
import { haptic } from "@/lib/native/haptics";

const TILE = "font-jp min-h-12 min-w-12 rounded-xl border px-3 text-xl font-semibold transition-colors";

/** Put the phrase together from pieces, for when talking isn't an option. */
export function TileBuilder({ phrase, others, onBuilt }: { phrase: Pick<Phrase, "words" | "reading">; others: Phrase[]; onBuilt: () => void }) {
  const uid = useId();
  const [{ answer, table }] = useState(() => tilesFor(phrase, others));
  /** Places in `table`, in the order they were tapped. */
  const [placed, setPlaced] = useState<number[]>([]);
  const [shake, setShake] = useState(false);
  const done = placed.length === answer.length && !shake;

  const tap = (i: number) => {
    if (done || shake) return;
    haptic("tick");
    const next = placed.includes(i) ? placed.filter((p) => p !== i) : [...placed, i];
    setPlaced(next);
    if (next.length < answer.length) return;
    if (next.every((p, n) => table[p] === answer[n])) {
      haptic("success");
      onBuilt();
      return;
    }
    haptic("error");
    setShake(true);
    // Keep the right start and hand back the rest.
    const good = next.findIndex((p, n) => table[p] !== answer[n]);
    setTimeout(() => {
      setPlaced(next.slice(0, good));
      setShake(false);
    }, 520);
  };

  return (
    <div className="flex flex-col gap-5">
      <div lang="ja" aria-live="polite" aria-label="Your phrase" className={`flex min-h-16 flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-dashed border-forest-300 p-2 ${shake ? "animate-shake" : ""}`}>
        {placed.map((p) => (
          <motion.button layoutId={`${uid}${p}`} key={p} type="button" onClick={() => tap(p)} className={`${TILE} ${done ? "border-forest-300 bg-forest-50 text-forest-900" : shake ? "border-shu/50 bg-shu-50 text-shu" : "border-rule bg-white"}`}>
            {table[p]}
          </motion.button>
        ))}
      </div>
      <div lang="ja" className="flex flex-wrap justify-center gap-2">
        {table.map((t, i) =>
          placed.includes(i) ? (
            <span key={i} aria-hidden="true" className={`${TILE} border-transparent bg-ink/[0.05] text-transparent`}>
              <span className="grid min-h-12 place-items-center">{t}</span>
            </span>
          ) : (
            <motion.button layoutId={`${uid}${i}`} key={i} type="button" onClick={() => tap(i)} className={`${TILE} border-rule bg-white shadow-[0_1px_0_var(--color-rule)] hover:border-forest-300`}>
              {t}
            </motion.button>
          ),
        )}
      </div>
    </div>
  );
}
