"use client";

import Link from "next/link";
import { Arrow } from "@/components/lingua/ui";
import { Word } from "@/components/phrases/PhraseText";
import { useVoice } from "@/components/phrases/useVoice";
import { VoiceButtons } from "@/components/phrases/VoiceButtons";
import type { Phrase } from "@/lib/phrases";
import { romajiWords } from "@/lib/phrases/romaji";

/** One phrase a day that English has no word for, with its voice and a way to its deck. */
export default function WordOfDayCard({ phrase }: { phrase: Phrase }) {
  const voice = useVoice(phrase);
  return (
    <div className="relative overflow-hidden rounded-3xl border border-rule bg-white p-5 shadow-[0_1px_0_var(--color-rule)]">
      <div className="flex items-start justify-between gap-4">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">Word of the day</p>
        {/* Little red seal, like the stamp on a calendar page */}
        <span lang="ja" aria-hidden="true" className="font-jp grid h-8 w-8 rotate-[-6deg] place-items-center rounded-md border-2 border-shu/70 text-sm text-shu">
          今
        </span>
      </div>
      <p lang="ja" className="font-jp mt-2 text-4xl leading-normal font-semibold">
        {phrase.words.map((w, i) => (
          <Word key={i} word={w} />
        ))}
      </p>
      <p className="mt-1 text-sm font-medium text-forest-700">{romajiWords(phrase.words).map((w) => w.join("")).join(" ")}</p>
      <p className="mt-3 font-display text-xl leading-snug">{phrase.meaning}</p>
      {phrase.note && <p className="mt-1 text-sm leading-relaxed text-ink-soft">{phrase.note}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <VoiceButtons voice={voice} />
        <Link href={`/dashboard/phrases/${phrase.deckId}`} className="group inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-forest-700 underline-offset-4 hover:underline">
          More like it <Arrow />
        </Link>
      </div>
    </div>
  );
}
