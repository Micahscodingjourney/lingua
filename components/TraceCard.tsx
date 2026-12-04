"use client";

import { useEffect, useRef, useState } from "react";
import HanziWriter from "hanzi-writer";

export type TraceMode = "watch" | "trace" | "blind";
type StrokeResult = "" | "ok" | "miss";

export type TraceResult = {
  character: string;
  mode: Exclude<TraceMode, "watch">;
  score: number; // 0 to 100: share of strokes right on the first try
  mistakesPerStroke: number[];
};

type Props = {
  character: string;
  mode: TraceMode;
  accent?: string;
  onComplete?: (result: TraceResult) => void;
  onMessage?: (msg: string) => void;
};

// Stroke data lives in /public/strokes/<codepoint hex>.json (see public/strokes/README.md).
const cache = new Map<string, { strokes: string[]; medians: number[][][] }>();

async function loadChar(char: string) {
  const hit = cache.get(char);
  if (hit) return hit;
  const cp = char.codePointAt(0)!.toString(16);
  const res = await fetch(`/strokes/${cp}.json`);
  if (!res.ok) throw new Error(`No stroke data for ${char}`);
  const data = await res.json();
  cache.set(char, data);
  return data;
}

export default function TraceCard({ character, mode, accent = "#6C63FF", onComplete, onMessage }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const writerRef = useRef<HanziWriter | null>(null);
  const [size, setSize] = useState(0);
  const [strokes, setStrokes] = useState<StrokeResult[]>([]);
  const [shake, setShake] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keep latest callbacks without re-running the writer effect.
  const cbRef = useRef({ onComplete, onMessage });
  useEffect(() => {
    cbRef.current = { onComplete, onMessage };
  });

  // Track the square's width so the writer always fills it.
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = Math.round(el.clientWidth);
      setSize((prev) => (Math.abs(prev - w) > 16 ? w : prev));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || !size) return;
    let cancelled = false;
    el.innerHTML = "";

    const writer = HanziWriter.create(el, character, {
      width: size,
      height: size,
      padding: Math.round(size * 0.08),
      strokeColor: "#1A1A2E",
      outlineColor: "#E4E2DD",
      drawingColor: accent,
      highlightColor: accent,
      drawingWidth: Math.max(12, Math.round(size / 28)),
      strokeAnimationSpeed: 1.1,
      delayBetweenStrokes: 220,
      showCharacter: false,
      showOutline: mode !== "blind",
      charDataLoader: (char, onLoad, onError) => {
        loadChar(char).then(onLoad).catch((e) => {
          if (!cancelled) setError("Stroke data missing for this character.");
          onError(e);
        });
      },
      onLoadCharDataSuccess: (data) => {
        if (cancelled) return;
        const n = data.strokes.length;
        setStrokes(Array(n).fill(""));
        start(n);
      },
    });
    writerRef.current = writer;

    function start(n: number) {
      if (mode === "watch") {
        cbRef.current.onMessage?.("Watch the stroke order.");
        writer.animateCharacter({
          onComplete: () => !cancelled && cbRef.current.onMessage?.("Got it? Switch to Trace and write over the guide."),
        });
        return;
      }
      cbRef.current.onMessage?.(mode === "trace" ? "Trace stroke 1 over the faded guide." : "From memory: write it in the empty square.");
      const missed = new Map<number, number>();
      writer.quiz({
        leniency: mode === "blind" ? 1.1 : 1,
        showHintAfterMisses: 2,
        highlightOnComplete: true,
        onMistake: (d) => {
          if (cancelled) return;
          missed.set(d.strokeNum, d.mistakesOnStroke);
          setStrokes((s) => s.map((v, i) => (i === d.strokeNum ? "miss" : v)));
          setShake(true);
          setTimeout(() => setShake(false), 320);
          cbRef.current.onMessage?.(
            d.mistakesOnStroke >= 2
              ? `Hint shown for stroke ${d.strokeNum + 1}. Follow the glow.`
              : `Not quite. Check where stroke ${d.strokeNum + 1} starts and which way it goes.`
          );
          navigator.vibrate?.(30);
        },
        onCorrectStroke: (d) => {
          if (cancelled) return;
          setStrokes((s) => s.map((v, i) => (i === d.strokeNum ? (missed.has(i) ? "miss" : "ok") : v)));
          if (d.strokesRemaining) cbRef.current.onMessage?.(`Stroke ${d.strokeNum + 1} done. ${d.strokesRemaining} to go.`);
          navigator.vibrate?.(8);
        },
        onComplete: () => {
          if (cancelled) return;
          const score = Math.round((100 * (n - missed.size)) / n);
          cbRef.current.onComplete?.({
            character,
            mode: mode as "trace" | "blind",
            score,
            mistakesPerStroke: Array.from({ length: n }, (_, i) => missed.get(i) ?? 0),
          });
        },
      });
    }

    return () => {
      cancelled = true;
      try {
        writer.cancelQuiz();
      } catch {}
      writerRef.current = null;
    };
  }, [character, mode, size, accent]);

  return (
    <div className="w-full">
      <div
        className="relative w-full aspect-square"
        style={{ animation: shake ? "lingua-shake 0.32s" : undefined }}
      >
        <div className="absolute inset-0 bg-white rounded-3xl shadow-sm border-2 border-[#E4E2DD]" />
        {/* Genkō grid guides */}
        <div className="absolute inset-0 flex items-center pointer-events-none">
          <div className="w-full border-t border-dashed border-[#E4E2DD]" />
        </div>
        <div className="absolute inset-0 flex justify-center pointer-events-none">
          <div className="h-full border-l border-dashed border-[#E4E2DD]" />
        </div>
        <div ref={hostRef} className="absolute inset-0 touch-none" aria-label={`Writing area for ${character}`} />
        {error && (
          <p className="absolute inset-x-0 bottom-4 text-center text-xs text-[#FF9340]">{error}</p>
        )}
      </div>
      <div className="flex justify-center gap-1.5 mt-3 flex-wrap" aria-label="Stroke results">
        {strokes.map((s, i) => (
          <span
            key={i}
            className="w-7 h-7 rounded-md border text-xs grid place-items-center"
            style={
              s === "ok"
                ? { borderColor: accent, color: accent, backgroundColor: `${accent}1A` }
                : s === "miss"
                ? { borderColor: "#FF9340", color: "#FF9340" }
                : { borderColor: "#E4E2DD", color: "#9B9BAD" }
            }
          >
            {i + 1}
          </span>
        ))}
      </div>
    </div>
  );
}
