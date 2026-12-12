"use client";

import { useEffect, useRef, useState } from "react";
import TraceCard, { type TraceCardMode, type TraceProgress } from "./TraceCard";
import { combineResults } from "@/lib/lingua/combine";
import { loadStrokeData } from "@/lib/lingua/strokes";
import type { TraceResult } from "@/lib/lingua/types";

interface Props {
  /** One or more glyphs, e.g. "あ", "きゃ", "ファ", "出口". */
  text: string;
  mode: TraceCardMode;
  onComplete?: (result: TraceResult) => void;
  onStroke?: (p: TraceProgress) => void;
  onWatched?: () => void;
  replayKey?: number;
}

/**
 * Writes a run of glyphs one square at a time, like consecutive squares on
 * genkō paper. A single glyph renders a plain TraceCard. Combo kana (きゃ) and
 * sign words (出口) report one combined TraceResult at the end.
 */
export default function GlyphSequence({ text, mode, onComplete, onStroke, onWatched, replayKey = 0 }: Props) {
  const glyphs = Array.from(text);
  const [idx, setIdx] = useState(0);
  const parts = useRef<TraceResult[]>([]);
  const [counts, setCounts] = useState<number[] | null>(null);

  // Stroke counts per glyph, so progress reads "stroke 6 of 7" across the whole word.
  useEffect(() => {
    let live = true;
    Promise.all(Array.from(text).map((g) => loadStrokeData(g).then((d) => d.strokes.length)))
      .then((c) => live && setCounts(c))
      .catch(() => live && setCounts(null));
    return () => {
      live = false;
    };
  }, [text]);

  // Restart from the first glyph when the text, mode or replay key changes.
  const runKey = `${text}|${mode}|${replayKey}`;
  const [lastRun, setLastRun] = useState(runKey);
  if (lastRun !== runKey) {
    setLastRun(runKey);
    setIdx(0);
  }

  if (glyphs.length <= 1) {
    return <TraceCard char={text} mode={mode} replayKey={replayKey} onComplete={onComplete} onStroke={onStroke} onWatched={onWatched} />;
  }

  const last = idx === glyphs.length - 1;
  const before = counts ? counts.slice(0, idx).reduce((a, b) => a + b, 0) : 0;
  const wordTotal = counts ? counts.reduce((a, b) => a + b, 0) : null;

  return (
    <div className="w-full">
      <ol className="mb-3 flex justify-center gap-2" aria-label="Characters in this word">
        {glyphs.map((g, k) => (
          <li
            key={k}
            lang="ja"
            aria-current={k === idx ? "step" : undefined}
            className={`font-jp grid h-10 w-10 place-items-center rounded-lg border text-xl ${
              k === idx ? "border-forest-500 bg-forest-50 text-forest-900" : k < idx ? "border-forest-300 text-forest-500" : "border-rule text-ink-soft"
            }`}
          >
            {mode === "blind" && k >= idx ? "・" : g}
          </li>
        ))}
      </ol>
      <TraceCard
        key={`${runKey}|${idx}`}
        char={glyphs[idx]}
        mode={mode}
        onStroke={(p) => onStroke?.(wordTotal ? { ...p, strokeNum: before + p.strokeNum, totalStrokes: wordTotal } : p)}
        onWatched={() => {
          if (last) onWatched?.();
          else setTimeout(() => setIdx((i) => i + 1), 350);
        }}
        onComplete={(r) => {
          if (idx === 0) parts.current = [];
          parts.current.push(r);
          if (last) onComplete?.(combineResults(text, parts.current));
          else setTimeout(() => setIdx((i) => i + 1), 600);
        }}
      />
    </div>
  );
}
