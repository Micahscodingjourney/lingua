"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import type { ModuleSummary, Stage } from "@/lib/lingua/types";

const UNLOCK_AT = 0.8;

function Ring({ value, size = 44 }: { value: number; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-paper-2)" strokeWidth="4" fill="none" />
      <motion.circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke="var(--color-forest-500)"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - value) }}
        transition={{ duration: 0.8, ease: "easeOut" }}
      />
    </svg>
  );
}

// Rows ease up on first paint, staggered within each stage.
const enter = (i: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: 0.1 + Math.min(i, 6) * 0.05, duration: 0.45, ease: [0.22, 1, 0.36, 1] as const },
});

function ModuleRow({ m, next, i }: { m: ModuleSummary; next: boolean; i: number }) {
  const tone = m.locked
    ? "border-rule bg-paper-2 text-ink-soft"
    : next
      ? "border-forest-500 bg-white shadow-card ring-4 ring-forest-500/10"
      : "border-rule bg-white shadow-[0_1px_0_var(--color-rule)] group-hover:-translate-y-0.5 group-hover:border-forest-300 group-hover:shadow-card";
  const inner = (
    <div className={`flex items-center gap-4 rounded-2xl border px-4 py-3 transition-[border-color,box-shadow,transform] duration-200 ${tone}`}>
      <div className="relative grid place-items-center">
        {next && <span className="absolute inset-0 animate-ping rounded-full bg-forest-300/40 [animation-duration:2.4s]" aria-hidden="true" />}
        <Ring value={m.learnedRatio} />
        <span className="font-jp absolute text-lg" lang="ja">
          {m.characters[0]?.char}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{m.title}</p>
        <p className="truncate text-sm text-ink-soft">{m.subtitle}</p>
      </div>
      {m.locked ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-ink-soft" aria-label="Locked">
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 018 0v4" />
        </svg>
      ) : m.learnedRatio >= 1 ? (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-forest-500">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
          Learned
        </span>
      ) : next ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-forest-700 py-1.5 pr-2.5 pl-3 text-xs font-semibold text-white">
          {m.learnedRatio > 0 ? "Continue" : "Start"}
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
      ) : (
        <span className="text-xs font-semibold text-forest-700">{Math.round(m.learnedRatio * 100)}%</span>
      )}
    </div>
  );
  return (
    <motion.li {...enter(i)}>
      {m.locked ? (
        inner
      ) : (
        <Link href={`/dashboard/lesson/${m.id}`} className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2 focus-visible:ring-offset-paper">
          {inner}
        </Link>
      )}
      {m.hasCheckpoint && (
        <p className="mt-2 ml-4 text-xs font-medium uppercase tracking-[0.14em] text-kin">Checkpoint: mixed test</p>
      )}
    </motion.li>
  );
}

/**
 * Left-to-right path, laid out top-to-bottom on phones. Each stage opens at 80%
 * learned. The sign quiz node sits after katakana and grows with each tier.
 */
export default function LearningPath({ stages }: { stages: Stage[] }) {
  const katakanaIdx = stages.findIndex((s) => s.id === "katakana");
  const signsOpen = katakanaIdx >= 0 && stages[katakanaIdx].learnedRatio >= 1;
  const nextId = stages.flatMap((s) => s.modules).find((m) => !m.locked && m.learnedRatio < 1)?.id;

  return (
    <ol className="relative space-y-8 px-5 pb-10">
      <span className="absolute top-4 bottom-10 left-[2.25rem] w-px bg-rule" aria-hidden="true" />
      {stages.map((s, i) => (
        <li key={s.id} className="relative">
          <div className="mb-3 flex items-center gap-3">
            <span
              className={`relative z-[1] grid h-8 w-8 place-items-center rounded-full text-xs font-bold ring-4 ring-paper ${s.locked ? "bg-paper-2 text-ink-soft" : "bg-forest-700 text-white"}`}
            >
              {s.learnedRatio >= 1 ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-label="Done">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              ) : (
                i + 1
              )}
            </span>
            <div className="flex-1">
              <h2 className="font-display text-2xl leading-none">
                {s.label} <span className="font-jp ml-1 text-base text-ink-soft">{s.labelJp}</span>
              </h2>
              {s.locked && i > 0 && (
                <p className="mt-1 text-xs text-ink-soft">Opens at {Math.round(UNLOCK_AT * 100)}% of {stages[i - 1].label} learned</p>
              )}
            </div>
          </div>
          {s.modules.length > 0 ? (
            <ul className="ml-11 space-y-3">
              {s.modules.map((m, j) => (
                <ModuleRow key={m.id} m={m} next={m.id === nextId} i={j} />
              ))}
            </ul>
          ) : (
            <p className="ml-11 rounded-2xl border border-dashed border-rule px-4 py-3 text-sm text-ink-soft">Modules arrive with this tier.</p>
          )}

          {i === katakanaIdx && (
            <motion.div {...enter(0)} className="mt-6 ml-11">
              <Link
                href={signsOpen ? "/dashboard/signs" : "#"}
                aria-disabled={!signsOpen}
                className={`group relative block overflow-hidden rounded-2xl bg-forest-900 p-5 text-white transition-transform duration-200 ${signsOpen ? "hover:-translate-y-0.5" : "pointer-events-none"}`}
              >
                <span aria-hidden="true" lang="ja" className="font-jp pointer-events-none absolute -right-1 -bottom-6 text-[6.5rem] leading-none text-white/[0.07] select-none">
                  出口
                </span>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-300">Japan in the Wild</p>
                <p className="mt-1 font-display text-2xl">Read real signs</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-white/75">
                  {!signsOpen && (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <rect x="5" y="11" width="14" height="10" rx="2" />
                      <path d="M8 11V7a4 4 0 018 0v4" />
                    </svg>
                  )}
                  {signsOpen ? "Photos from Tokyo, using only what you know." : "Opens when katakana is done."}
                </p>
              </Link>
            </motion.div>
          )}
        </li>
      ))}
      <li className="ml-11 text-xs text-ink-soft">
        Kanji tiers follow community JLPT lists. The JLPT has not published official kanji lists since 2010, so tiers are unofficial.
      </li>
    </ol>
  );
}
