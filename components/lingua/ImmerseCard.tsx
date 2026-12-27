"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Arrow } from "./ui";

const TONE = {
  forest: {
    card: "bg-forest-900 text-white shadow-[0_18px_40px_-22px_rgb(18_48_31/0.9)]",
    eyebrow: "text-forest-300",
    body: "text-white/75",
    cta: "bg-paper text-forest-900 group-hover:bg-white",
  },
  paper: {
    card: "border border-rule bg-white shadow-card",
    eyebrow: "text-forest-500",
    body: "text-ink-soft",
    cta: "bg-forest-700 text-white group-hover:bg-forest-900",
  },
} as const;

/**
 * A big card on the Immerse page for one way to practice. The whole card is
 * the link; the button inside just shows where it leads. `art` sits above the
 * text and is decoration only.
 */
export function ImmerseCard({
  href,
  eyebrow,
  title,
  body,
  cta,
  art,
  tone = "forest",
}: {
  href: string;
  eyebrow: string;
  title: string;
  body: ReactNode;
  cta: string;
  art?: ReactNode;
  tone?: keyof typeof TONE;
}) {
  const t = TONE[tone];
  return (
    <Link href={href} className={`group relative block overflow-hidden rounded-3xl p-5 transition-transform duration-300 hover:-translate-y-0.5 active:scale-[0.99] ${t.card}`}>
      {art && (
        <div aria-hidden="true" className="pointer-events-none">
          {art}
        </div>
      )}
      <p className={`text-xs font-semibold uppercase tracking-[0.18em] ${t.eyebrow}`}>{eyebrow}</p>
      <h2 className="mt-1 font-display text-3xl leading-tight text-balance">{title}</h2>
      <p className={`mt-1 text-[15px] leading-relaxed ${t.body}`}>{body}</p>
      <span className={`mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold transition-colors ${t.cta}`}>
        {cta} <Arrow />
      </span>
    </Link>
  );
}

/** A compact row for the quieter options under the big cards. */
export function ImmerseRow({ href, glyph, title, body }: { href: string; glyph: string; title: string; body: string }) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-4 rounded-2xl border border-rule bg-white px-4 py-3 shadow-[0_1px_0_var(--color-rule)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-forest-300 hover:shadow-card"
    >
      <span lang="ja" aria-hidden="true" className="font-jp grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-paper-2 text-xl text-forest-700">
        {glyph}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-ink-soft">{body}</span>
      </span>
      <Arrow className="shrink-0 text-ink-soft group-hover:text-forest-700" />
    </Link>
  );
}
