import Link from "next/link";
import { SET_META, TraceSet } from "@/lib/trace-data";
import { Reveal } from "@/components/lingua/Reveal";

const SETS: { id: TraceSet; glyph: string }[] = [
  { id: "hiragana", glyph: "あ" },
  { id: "katakana", glyph: "ア" },
  { id: "kanji-n5", glyph: "字" },
];

export default function TracePage() {
  return (
    <div className="px-5 pt-12 pb-4">
      <Reveal className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">Free writing</p>
        <h1 className="mt-1 font-display text-4xl leading-tight">Pick a set, then write.</h1>
        <p className="mt-2 text-ink-soft">Watch the strokes, trace over the guide, or write it blind.</p>
      </Reveal>

      <ul className="space-y-3">
        {SETS.map(({ id, glyph }, i) => {
          const meta = SET_META[id];
          return (
            <li key={id}>
              <Reveal order={i + 1}>
                <Link
                  href={`/dashboard/trace/${id}`}
                  className="group flex items-center gap-4 rounded-2xl border border-rule bg-white p-4 shadow-[0_1px_0_var(--color-rule)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-forest-300 hover:shadow-card"
                >
                  <span lang="ja" aria-hidden="true" className="font-jp grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-paper-2 text-3xl text-forest-700 transition-colors group-hover:bg-forest-50">
                    {glyph}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold">{meta.label}</span>
                      <span className="text-xs font-semibold tabular-nums text-ink-soft">{meta.count} characters</span>
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-soft">{meta.description}</span>
                  </span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-ink-soft transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-forest-700">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </Link>
              </Reveal>
            </li>
          );
        })}
      </ul>

      <Reveal order={4} className="mt-6 rounded-2xl border border-dashed border-forest-300 bg-forest-50 p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-forest-700">How it works</p>
        <p className="mt-1 text-sm leading-relaxed text-ink">
          Each character starts as a faint guide. Trace it with your finger or a stylus and every stroke is checked for order and direction.
          Then try it blind, with no guide at all.
        </p>
      </Reveal>
    </div>
  );
}
