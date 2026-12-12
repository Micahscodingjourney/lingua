"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useAnimationControls } from "framer-motion";
import HanziWriter from "hanzi-writer";
import GenkoGrid from "./GenkoGrid";
import { charDataLoader, loadStrokeData } from "@/lib/lingua/strokes";
import { haptic } from "@/lib/native/haptics";
import { gradeFor, type TraceResult } from "@/lib/lingua/types";

export type TraceCardMode = "watch" | "trace" | "blind";

export interface TraceProgress {
  strokeNum: number; // 0-based index of the stroke just attempted
  totalStrokes: number;
  correct: boolean;
  mistakesOnStroke: number;
}

interface Props {
  char: string;
  mode: TraceCardMode;
  /** Fired when a trace/blind quiz finishes. */
  onComplete?: (result: TraceResult) => void;
  /** Fired after each stroke attempt. */
  onStroke?: (p: TraceProgress) => void;
  /** Fired when the watch animation has played through once. */
  onWatched?: () => void;
  /** Bump to replay the watch animation or restart the quiz. */
  replayKey?: number;
  /** Brush overlay that thickens with speed. Off falls back to Hanzi Writer's flat line. */
  brush?: boolean;
  /** Hanzi Writer leniency; defaults to TRACE_LENIENCY / BLIND_LENIENCY. Lower is stricter. */
  leniency?: number;
  /** Row of numbered cells under the grid that turn green or vermilion per stroke. */
  showStrokeCells?: boolean;
  /** Short coaching line under the grid ("Stroke 2 done, 1 to go"). */
  showCoaching?: boolean;
  className?: string;
}

const INK = "#1c2420";
const OUTLINE = "#d6cfbd";
const HIGHLIGHT = "#8fb9a1"; // forest-300, used for hints
const COMPLETE = "#2f6b4f"; // forest-500 flash on finish
const SHU = "#c8553d";
const PADDING_RATIO = 0.08;

/**
 * Tuned with `npm run eval:strokes` (1,875 seeded traces, Dec 12 2026):
 * false rejects on good traces were 3.2% at 1.0, 1.5% at 1.1, 1.2% at 1.2
 * and 0.8% at 1.3, with 0% false accepts at every level. Trace mode is the
 * more forgiving of the two, since the learner is following a guide.
 */
export const TRACE_LENIENCY = 1.3;
export const BLIND_LENIENCY = 1.2;

/**
 * Writes one character on a genkō grid using Hanzi Writer with youyin stroke data.
 *  - watch: numbered stroke-order animation, once.
 *  - trace: faded guide, quiz mode checks each stroke in order.
 *  - blind: no guide, same checks.
 * Score = strokes right first try / total strokes. Hint shows after 2 misses.
 */
export default function TraceCard({
  char,
  mode,
  onComplete,
  onStroke,
  onWatched,
  replayKey = 0,
  brush = true,
  leniency,
  showStrokeCells = true,
  showCoaching = true,
  className = "",
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<HTMLCanvasElement>(null);
  const writerRef = useRef<HanziWriter | null>(null);
  const [size, setSize] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [numbers, setNumbers] = useState<{ x: number; y: number }[]>([]);
  const [shownNumbers, setShownNumbers] = useState(0);
  const [cells, setCells] = useState<("" | "ok" | "miss")[]>([]);
  const [coach, setCoach] = useState("");
  const shake = useAnimationControls();

  // Keep latest callbacks without re-creating the writer.
  const cb = useRef({ onComplete, onStroke, onWatched });
  useEffect(() => {
    cb.current = { onComplete, onStroke, onWatched };
  });

  // Reset per-run UI state when the writer is about to be rebuilt
  // (React's "adjust state when a prop changes" pattern, no effect needed).
  const runKey = `${char}|${mode}|${size}|${replayKey}`;
  const [lastRun, setLastRun] = useState(runKey);
  if (lastRun !== runKey) {
    setLastRun(runKey);
    setStatus("loading");
    setNumbers([]);
    setShownNumbers(0);
    setCells([]);
    setCoach("");
  }

  /* ---------- size tracking ---------- */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      setSize((prev) => (Math.abs(prev - w) > 2 ? w : prev));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* ---------- brush overlay ---------- */
  const brushState = useRef({ drawing: false, lastX: 0, lastY: 0, lastT: 0, width: 0 });

  const clearInk = useCallback(() => {
    const c = inkRef.current;
    const ctx = c?.getContext("2d");
    if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
  }, []);

  const tintInk = useCallback((color: string) => {
    const c = inkRef.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.restore();
  }, []);

  useEffect(() => {
    const c = inkRef.current;
    if (!c || !size) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = size * dpr;
    c.height = size * dpr;
    c.style.width = `${size}px`;
    c.style.height = `${size}px`;
    c.getContext("2d")?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }, [size]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || !brush || mode === "watch") return;
    const base = Math.max(6, size * 0.045);
    const st = brushState.current;

    const pos = (e: PointerEvent) => {
      const r = wrap.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: PointerEvent) => {
      const { x, y } = pos(e);
      Object.assign(st, { drawing: true, lastX: x, lastY: y, lastT: e.timeStamp, width: base * 0.7 });
      clearInk();
    };
    const move = (e: PointerEvent) => {
      if (!st.drawing) return;
      const ctx = inkRef.current?.getContext("2d");
      if (!ctx) return;
      const events = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [e];
      for (const ev of events.length ? events : [e]) {
        const { x, y } = pos(ev);
        const dt = Math.max(1, ev.timeStamp - st.lastT);
        const dist = Math.hypot(x - st.lastX, y - st.lastY);
        const v = dist / dt; // px per ms
        // Spec: line thickens with speed. Clamp and ease so it reads as a brush, not a spike.
        const target = base * Math.min(1.6, Math.max(0.6, 0.65 + v * 0.55));
        const w = st.width + (target - st.width) * 0.25;
        ctx.strokeStyle = INK;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(st.lastX, st.lastY);
        ctx.lineTo(x, y);
        ctx.stroke();
        Object.assign(st, { lastX: x, lastY: y, lastT: ev.timeStamp, width: w });
      }
    };
    const up = () => {
      st.drawing = false;
    };
    wrap.addEventListener("pointerdown", down);
    wrap.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      wrap.removeEventListener("pointerdown", down);
      wrap.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [brush, mode, size, clearInk]);

  /* ---------- writer lifecycle ---------- */
  useEffect(() => {
    const target = targetRef.current;
    if (!target || !size) return;
    let cancelled = false;
    target.innerHTML = "";
    clearInk();

    const padding = Math.round(size * PADDING_RATIO);
    const writer = HanziWriter.create(target, char, {
      width: size,
      height: size,
      padding,
      charDataLoader,
      showCharacter: false,
      showOutline: mode !== "blind",
      strokeColor: INK,
      outlineColor: OUTLINE,
      highlightColor: HIGHLIGHT,
      highlightCompleteColor: COMPLETE,
      drawingColor: brush ? "rgba(0,0,0,0)" : INK,
      drawingWidth: Math.max(8, size * 0.05),
      strokeAnimationSpeed: 1,
      delayBetweenStrokes: 280,
      strokeFadeDuration: 250,
      showHintAfterMisses: 2,
      highlightOnComplete: true,
      onLoadCharDataSuccess: () => !cancelled && setStatus("ready"),
      onLoadCharDataError: () => !cancelled && setStatus("error"),
    });
    writerRef.current = writer;

    const run = async () => {
      const data = await loadStrokeData(char).catch(() => null);
      if (cancelled || !data) return;
      const total = data.strokes.length;
      setCells(Array(total).fill(""));

      if (mode === "watch") {
        const t = HanziWriter.getScalingTransform(size, size, padding);
        setNumbers(
          data.medians.map((m) => {
            const [px, py] = m[0];
            return { x: t.x + px * t.scale, y: size - t.y - py * t.scale };
          }),
        );
        setCoach("Watch the stroke order.");
        for (let i = 0; i < total; i++) {
          if (cancelled) return;
          setShownNumbers(i + 1);
          await writer.animateStroke(i);
          await new Promise((r) => setTimeout(r, 180));
        }
        if (!cancelled) {
          setCoach("");
          cb.current.onWatched?.();
        }
        return;
      }

      const started = performance.now();
      const missed = new Map<number, number>();
      setCoach(mode === "trace" ? "Trace stroke 1 over the faded guide." : "From memory: write it in the empty square.");
      writer.quiz({
        leniency: leniency ?? (mode === "blind" ? BLIND_LENIENCY : TRACE_LENIENCY),
        showHintAfterMisses: 2,
        onCorrectStroke: (s) => {
          if (cancelled) return;
          setCells((c) => c.map((v, i) => (i === s.strokeNum ? (missed.has(i) ? "miss" : "ok") : v)));
          if (s.strokesRemaining) setCoach(`Stroke ${s.strokeNum + 1} done. ${s.strokesRemaining} to go.`);
          haptic("tick");
          setTimeout(clearInk, 60);
          cb.current.onStroke?.({ strokeNum: s.strokeNum, totalStrokes: total, correct: true, mistakesOnStroke: s.mistakesOnStroke });
        },
        onMistake: (s) => {
          if (cancelled) return;
          missed.set(s.strokeNum, s.mistakesOnStroke);
          setCells((c) => c.map((v, i) => (i === s.strokeNum ? "miss" : v)));
          setCoach(
            s.mistakesOnStroke >= 2
              ? `Hint shown for stroke ${s.strokeNum + 1}. Follow the glow.`
              : `Not quite. Check where stroke ${s.strokeNum + 1} starts and which way it goes.`,
          );
          haptic("error");
          tintInk(SHU);
          setTimeout(clearInk, 320);
          shake.start({ x: [0, -7, 7, -5, 5, -2, 0], transition: { duration: 0.36 } });
          cb.current.onStroke?.({ strokeNum: s.strokeNum, totalStrokes: total, correct: false, mistakesOnStroke: s.mistakesOnStroke });
        },
        onComplete: (summary) => {
          if (cancelled) return;
          const firstTry = total - missed.size;
          const score = total ? firstTry / total : 0;
          setCoach("");
          haptic("success");
          cb.current.onComplete?.({
            char,
            totalStrokes: total,
            firstTryStrokes: firstTry,
            totalMistakes: summary.totalMistakes,
            mistakesPerStroke: Array.from({ length: total }, (_, i) => missed.get(i) ?? 0),
            score,
            grade: gradeFor(score),
            mode: mode === "blind" ? "blind" : "trace",
            durationMs: Math.round(performance.now() - started),
          });
        },
      });
    };
    run();

    return () => {
      cancelled = true;
      try {
        writer.cancelQuiz();
      } catch {
        /* not quizzing */
      }
      writerRef.current = null;
      target.innerHTML = "";
    };
    // size only changes on real layout changes; replayKey restarts on purpose
  }, [char, mode, size, replayKey, brush, leniency, clearInk, tintInk, shake]);

  return (
    <div className={`w-full ${className}`}>
    <motion.div
      animate={shake}
      ref={wrapRef}
      className="trace-surface relative aspect-square w-full overflow-hidden rounded-2xl bg-white shadow-card"
      aria-label={mode === "watch" ? `Stroke order for ${char}` : `Write ${char}`}
      role="img"
    >
      <GenkoGrid />
      <div ref={targetRef} className="absolute inset-0" />
      <canvas ref={inkRef} className="pointer-events-none absolute inset-0" />
      {mode === "watch" && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          {numbers.slice(0, shownNumbers).map((p, i) => (
            <g key={i} transform={`translate(${p.x} ${p.y})`}>
              <circle r={11} fill="var(--color-forest-700)" opacity={0.92} />
              <text textAnchor="middle" dy="0.35em" fontSize="12" fontWeight={600} fill="white" className="font-sans">
                {i + 1}
              </text>
            </g>
          ))}
        </svg>
      )}
      {status === "loading" && (
        <div className="absolute inset-0 grid place-items-center">
          <span className="font-jp text-[9rem] leading-none text-rule/60 animate-pulse">{char}</span>
        </div>
      )}
      {status === "error" && (
        <div className="absolute inset-0 grid place-items-center bg-white/80 p-6 text-center text-sm text-ink-soft">
          No stroke data for {char} yet.
        </div>
      )}
    </motion.div>
    {showStrokeCells && mode !== "watch" && cells.length > 0 && (
      <ol className="mt-3 flex flex-wrap justify-center gap-1.5" aria-label="Stroke results">
        {cells.map((v, i) => (
          <li
            key={i}
            className={`grid h-7 w-7 place-items-center rounded-md border text-xs font-medium ${
              v === "ok" ? "border-forest-500 bg-forest-50 text-forest-700" : v === "miss" ? "border-shu bg-shu-50 text-shu" : "border-rule text-ink-soft"
            }`}
          >
            {i + 1}
          </li>
        ))}
      </ol>
    )}
    {showCoaching && (
      <p className="mt-2 min-h-5 text-center text-sm text-ink-soft" aria-live="polite">
        {coach}
      </p>
    )}
    </div>
  );
}
