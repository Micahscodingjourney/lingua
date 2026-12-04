"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { TRACE_DATA, SET_META, TraceSet, TraceChar } from "@/lib/trace-data";
import { sm2, isDue, defaultSRS, loadSRSData, saveSRSData, CardSRSData } from "@/lib/sm2";
import TraceCard, { TraceMode, TraceResult } from "@/components/TraceCard";

type SessionCard = TraceChar & { srs: CardSRSData; isNew: boolean };
type Phase = "practice" | "done";

// A blind write at or above this score counts as "Nailed it" for spaced repetition.
const PASS_SCORE = 70;

const STORAGE_NS = (set: string) => `trace_${set}`;

function buildSession(set: TraceSet): SessionCard[] {
  const stored = loadSRSData(STORAGE_NS(set));
  const all = TRACE_DATA[set] ?? [];
  const due: SessionCard[] = [];
  const newCards: SessionCard[] = [];
  for (const card of all) {
    const srs = stored[card.id] ?? defaultSRS();
    const isNew = !stored[card.id];
    if (isNew || isDue(srs)) {
      (isNew ? newCards : due).push({ ...card, srs, isNew });
    }
  }
  const shuffle = <T,>(arr: T[]) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  return [...shuffle(due), ...shuffle(newCards)];
}

export default function TraceSessionPage() {
  const params = useParams();
  const set = params.set as TraceSet;
  const meta = SET_META[set];

  const [queue, setQueue] = useState<SessionCard[]>([]);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("practice");
  const [picked, setPicked] = useState<{ id: string; mode: TraceMode } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<(TraceResult & { id: string }) | null>(null);
  const [stats, setStats] = useState({ known: 0, again: 0 });
  const [srsStore, setSrsStore] = useState<Record<string, CardSRSData>>({});

  useEffect(() => {
    const session = buildSession(set);
    setQueue(session);
    setSrsStore(loadSRSData(STORAGE_NS(set)));
    if (session.length === 0) setPhase("done");
  }, [set]);

  const current = queue[index];

  // New cards start by watching the stroke order; reviews go straight to writing from memory.
  const mode: TraceMode =
    current && picked?.id === current.id ? picked.mode : current?.isNew ? "watch" : "blind";
  const shown = current && result?.id === current.id ? result : null;

  function switchMode(m: TraceMode) {
    if (!current) return;
    setPicked({ id: current.id, mode: m });
    setResult(null);
    setAttempt((n) => n + 1);
  }

  function handleTraceComplete(r: TraceResult) {
    if (!current) return;
    setResult({ ...r, id: current.id });
  }

  function handleGrade(grade: 0 | 4) {
    if (!current) return;
    const updated = sm2(grade, current.srs);
    const newStore = { ...srsStore, [current.id]: updated };
    setSrsStore(newStore);
    saveSRSData(STORAGE_NS(set), newStore);

    if (grade === 0) {
      setStats((s) => ({ ...s, again: s.again + 1 }));
      setQueue((q) => {
        const next = [...q];
        const [card] = next.splice(index, 1);
        const insertAt = Math.min(index + 4, next.length);
        next.splice(insertAt, 0, { ...card, srs: updated });
        return next;
      });
    } else {
      setStats((s) => ({ ...s, known: s.known + 1 }));
      if (index + 1 >= queue.length) {
        setPhase("done");
        return;
      }
      setIndex((i) => i + 1);
    }
    setResult(null);
    setPicked(null);
    setAttempt((n) => n + 1);
  }

  if (!meta) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-[#9B9BAD]">Invalid set.</p>
      </div>
    );
  }

  // ── All caught up ────────────────────────────────────────────────────
  if (phase === "done" && stats.known === 0 && stats.again === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <div className="text-6xl mb-4">✅</div>
        <h1 className="text-3xl text-[#1A1A2E] mb-2" style={{ fontFamily: "var(--font-dm-serif)" }}>
          All caught up!
        </h1>
        <p className="text-[#6B6B80] mb-8">No characters due for {meta.label} right now.</p>
        <Link href="/dashboard/trace" className="rounded-xl bg-[#6C63FF] text-white font-semibold px-6 py-3 text-sm hover:bg-[#5A52E0] transition-colors">
          Back to sets
        </Link>
      </div>
    );
  }

  // ── Session done ─────────────────────────────────────────────────────
  if (phase === "done") {
    const accuracy = Math.round((stats.known / (stats.known + stats.again)) * 100) || 0;
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <div className="text-6xl mb-4">{accuracy >= 80 ? "🖊️" : "📝"}</div>
        <h1 className="text-3xl text-[#1A1A2E] mb-2" style={{ fontFamily: "var(--font-dm-serif)" }}>
          {accuracy >= 80 ? "Nice handwriting!" : "Keep practicing!"}
        </h1>
        <p className="text-[#6B6B80] mb-8">{stats.known} nailed · {stats.again} to review</p>
        <div className="bg-white rounded-3xl p-6 w-full max-w-xs shadow-sm mb-8">
          <div className="flex justify-around">
            <div><p className="text-3xl font-bold text-[#30C06E]">{stats.known}</p><p className="text-xs text-[#9B9BAD] mt-1">Nailed</p></div>
            <div className="w-px bg-[#EEECE8]" />
            <div><p className="text-3xl font-bold text-[#FF9340]">{stats.again}</p><p className="text-xs text-[#9B9BAD] mt-1">Again</p></div>
            <div className="w-px bg-[#EEECE8]" />
            <div><p className="text-3xl font-bold text-[#6C63FF]">{accuracy}%</p><p className="text-xs text-[#9B9BAD] mt-1">Accuracy</p></div>
          </div>
        </div>
        <div className="flex gap-3 w-full max-w-xs">
          <Link href="/dashboard/trace" className="flex-1 rounded-xl border border-[#E4E2DD] bg-white text-[#4A4A5A] font-semibold py-3 text-sm text-center hover:bg-[#F7F5F0] transition-colors">
            All sets
          </Link>
          <Link href="/dashboard" className="flex-1 rounded-xl bg-[#6C63FF] text-white font-semibold py-3 text-sm text-center hover:bg-[#5A52E0] transition-colors">
            Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (!current) return null;

  // ── Practice ─────────────────────────────────────────────────────────
  const passed = shown ? shown.score >= PASS_SCORE : false;
  const MODES: { id: TraceMode; label: string }[] = [
    { id: "watch", label: "1 Watch" },
    { id: "trace", label: "2 Trace" },
    { id: "blind", label: "3 Blind" },
  ];

  return (
    <div className="min-h-screen flex flex-col px-5 pt-12 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <Link href="/dashboard/trace" className="text-[#9B9BAD]" aria-label="Back to sets">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M15 18L9 12L15 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold rounded-full px-3 py-1" style={{ color: meta.color, backgroundColor: meta.bg }}>
            {meta.label}
          </span>
          {current.isNew && (
            <span className="text-xs font-semibold bg-[#E8F7EE] text-[#30C06E] rounded-full px-2 py-0.5">New</span>
          )}
        </div>
        <span className="text-xs text-[#9B9BAD]">{index + 1} / {queue.length}</span>
      </div>

      {/* Progress */}
      <div className="h-1.5 bg-[#EEECE8] rounded-full overflow-hidden mb-6">
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${(index / queue.length) * 100}%`, backgroundColor: meta.color }} />
      </div>

      {/* Reading + meaning */}
      <div className="text-center mb-4">
        <p className="text-2xl font-semibold text-[#1A1A2E]">{current.reading}</p>
        {current.meaning && <p className="text-sm text-[#9B9BAD] mt-0.5">{current.meaning}</p>}
      </div>

      <div className="flex-1 flex flex-col items-center">
        {/* Mode switch */}
        <div className="grid grid-cols-3 gap-2 w-full max-w-xs mb-4" role="group" aria-label="Practice mode">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => switchMode(m.id)}
              aria-pressed={mode === m.id}
              className="rounded-xl py-2.5 text-sm font-semibold border transition-colors"
              style={
                mode === m.id
                  ? { backgroundColor: "#1A1A2E", borderColor: "#1A1A2E", color: "white" }
                  : { backgroundColor: "white", borderColor: "#E4E2DD", color: "#4A4A5A" }
              }
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="w-full max-w-xs mb-4">
          <TraceCard
            key={`${current.id}-${attempt}`}
            character={current.character}
            mode={mode}
            accent={meta.color}
            onMessage={setMessage}
            onComplete={handleTraceComplete}
          />
        </div>

        {!shown && (
          <div className="w-full max-w-xs space-y-3">
            <p className="text-center text-sm text-[#6B6B80] min-h-[2.5em]">{message}</p>
            <div className="flex gap-3">
              <button
                onClick={() => switchMode(mode)}
                className="flex-1 rounded-xl border border-[#E4E2DD] bg-white text-[#4A4A5A] font-semibold py-3 text-sm hover:bg-[#F7F5F0] transition-colors"
              >
                Restart
              </button>
              {mode !== "blind" && (
                <button
                  onClick={() => switchMode(mode === "watch" ? "trace" : "blind")}
                  className="flex-1 rounded-xl text-white font-semibold py-3 text-sm transition-colors"
                  style={{ backgroundColor: meta.color }}
                >
                  {mode === "watch" ? "Trace it →" : "Skip to blind →"}
                </button>
              )}
            </div>
          </div>
        )}

        {shown && (
          <div className="w-full max-w-xs space-y-3">
            <p className="text-center">
              <span className="text-3xl text-[#1A1A2E]" style={{ fontFamily: "var(--font-dm-serif)" }}>{shown.score}%</span>{" "}
              <span className="text-sm text-[#6B6B80]">
                {shown.score === 100 ? "Clean." : passed ? "Pass." : "Not yet."}
                {shown.mode === "trace" ? " Now write it from memory." : ""}
              </span>
            </p>
            {shown.mode === "trace" ? (
              <div className="flex gap-3">
                <button
                  onClick={() => switchMode("trace")}
                  className="flex-1 rounded-xl border border-[#E4E2DD] bg-white text-[#4A4A5A] font-semibold py-3 text-sm hover:bg-[#F7F5F0] transition-colors"
                >
                  Trace again
                </button>
                <button
                  onClick={() => switchMode("blind")}
                  className="flex-1 rounded-xl text-white font-semibold py-3 text-sm"
                  style={{ backgroundColor: meta.color }}
                >
                  Write blind →
                </button>
              </div>
            ) : (
              <button
                onClick={() => handleGrade(passed ? 4 : 0)}
                className="w-full rounded-2xl font-semibold py-4 text-sm transition-colors"
                style={passed ? { backgroundColor: "#E8F7EE", color: "#30C06E" } : { backgroundColor: "#FFE8CC", color: "#FF9340" }}
              >
                <span className="block">{passed ? "Nailed it ✓ Continue" : "Review again soon"}</span>
                <span className="text-xs font-normal opacity-70">
                  {passed
                    ? current.srs.repetitions === 0 ? "next review in 1 day" : current.srs.repetitions === 1 ? "next review in 6 days" : `next review in ~${Math.round(current.srs.interval * current.srs.easeFactor)}d`
                    : "comes back in this session"}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
