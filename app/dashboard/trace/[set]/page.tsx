"use client";

import { use, useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import TraceCard, { type TraceCardMode } from "@/components/lingua/TraceCard";
import { GradeStamp } from "@/components/lingua/ui";
import { TRACE_DATA, SET_META, type TraceSet } from "@/lib/trace-data";
import type { TraceResult } from "@/lib/lingua/types";

const MODES: { id: TraceCardMode; label: string }[] = [
  { id: "watch", label: "Watch" },
  { id: "trace", label: "Trace" },
  { id: "blind", label: "Blind" },
];

/** Free practice: pick any character in a set and watch, trace or write it blind. */
export default function TraceSetPage({ params }: { params: Promise<{ set: string }> }) {
  const { set } = use(params);
  const chars = TRACE_DATA[set as TraceSet];
  if (!chars) notFound();
  const meta = SET_META[set as TraceSet];

  const [idx, setIdx] = useState(0);
  const [mode, setMode] = useState<TraceCardMode>("trace");
  const [replay, setReplay] = useState(0);
  const [result, setResult] = useState<TraceResult | null>(null);
  const c = chars[idx];

  const go = (i: number) => {
    setIdx((i + chars.length) % chars.length);
    setResult(null);
  };

  return (
    <div className="flex flex-col gap-5 px-5 pt-6">
      <header className="flex items-center justify-between">
        <Link href="/dashboard/trace" className="text-sm text-ink-soft hover:text-ink">
          ← {meta.label}
        </Link>
        <span className="text-sm text-ink-soft">
          {idx + 1} / {chars.length}
        </span>
      </header>

      <div className="flex items-end justify-between">
        <div>
          <p className="font-display text-3xl leading-none">{c.reading}</p>
          {c.meaning && <p className="mt-1 text-ink-soft">{c.meaning}</p>}
        </div>
        <div className="flex rounded-full bg-paper-2 p-1" role="tablist">
          {MODES.map((m) => (
            <button
              key={m.id}
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => {
                setMode(m.id);
                setResult(null);
              }}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${mode === m.id ? "bg-white text-forest-700 shadow-sm" : "text-ink-soft"}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <TraceCard key={c.id} char={c.character} mode={mode} replayKey={replay} onComplete={setResult} />

      <div className="flex min-h-12 items-center justify-center">
        {result && <GradeStamp grade={result.grade} score={result.score} />}
      </div>

      <div className="flex items-center justify-between gap-3">
        <button onClick={() => go(idx - 1)} className="min-h-12 flex-1 rounded-full border border-rule bg-white font-medium">
          Previous
        </button>
        <button
          onClick={() => {
            setResult(null);
            setReplay((r) => r + 1);
          }}
          className="min-h-12 rounded-full px-4 text-ink-soft"
        >
          Again
        </button>
        <button onClick={() => go(idx + 1)} className="min-h-12 flex-1 rounded-full bg-forest-700 font-semibold text-white">
          Next
        </button>
      </div>

      <div className="grid grid-cols-8 gap-1.5 pb-4">
        {chars.map((ch, i) => (
          <button
            key={ch.id}
            onClick={() => go(i)}
            className={`font-jp aspect-square rounded-lg text-lg ${i === idx ? "bg-forest-700 text-white" : "bg-white text-ink"}`}
            lang="ja"
          >
            {ch.character}
          </button>
        ))}
      </div>
    </div>
  );
}
