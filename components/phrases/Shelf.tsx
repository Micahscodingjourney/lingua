"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ImmerseRow } from "@/components/lingua/ImmerseCard";
import { Reveal } from "@/components/lingua/Reveal";
import { Arrow } from "@/components/lingua/ui";
import { decksInStage, getPhrase, STAGES, type Deck } from "@/lib/phrases";
import { useProgress } from "@/lib/phrases/progress";
import { nextPhrases } from "@/lib/phrases/rounds";
import type { Hold } from "@/lib/phrases/schedule";
import { duePhraseIds, holdsOf, metCount, mineDeck, upNext } from "@/lib/phrases/shelf";
import { useNow } from "@/lib/phrases/useNow";
import { BackFace, Card, DeckFace, Fan, JapaneseFace } from "./Karuta";
import { useVoiceUnlock } from "./useVoice";

const EYEBROW = "text-xs font-semibold uppercase tracking-[0.18em]";

/** One mark per card, so a deck's state reads at a glance. */
export function Meter({ holds, className = "" }: { holds: Hold[]; className?: string }) {
  const met = holds.filter((h) => h !== "new").length;
  const color: Record<Hold, string> = { new: "bg-ink/10", met: "bg-forest-300", known: "bg-forest-500", kept: "bg-kin" };
  return (
    <span className={`flex gap-[2px] ${className}`} role="img" aria-label={`${met} of ${holds.length} met`}>
      {holds.map((h, i) => (
        <span key={i} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${color[h]}`} />
      ))}
    </span>
  );
}

function DeckTile({ deck, holds }: { deck: Deck; holds: Hold[] }) {
  const started = holds.some((h) => h !== "new");
  return (
    <Link href={`/dashboard/phrases/${deck.id}`} className="group block rounded-xl">
      <span className="relative block transition-transform duration-300 group-hover:-translate-y-1 group-active:scale-[0.98]">
        <span aria-hidden="true" className="absolute inset-0 translate-x-[2px] translate-y-[4px] rotate-[3deg] rounded-[6px] bg-forest-900/85" />
        <span aria-hidden="true" className="absolute inset-0 translate-y-[2px] -rotate-[1.6deg] rounded-[6px] bg-forest-500" />
        <Card front={started ? <DeckFace deck={deck} /> : <BackFace paper={deck.stage} label={deck.titleJa} />} />
      </span>
      <Meter holds={holds} className="mt-3" />
      <span className="mt-1.5 block text-[13px] leading-tight font-semibold">{deck.title}</span>
    </Link>
  );
}

/** The one thing to do now, on dark green like the lesson card on Home. */
function NextCard({ href, eyebrow, title, body, cta, art }: { href: string; eyebrow: string; title: string; body: string; cta: string; art: ReactNode }) {
  return (
    <Link
      href={href}
      className="group relative block overflow-hidden rounded-3xl bg-forest-900 p-5 text-white shadow-[0_18px_40px_-22px_rgb(18_48_31/0.9)] transition-transform duration-300 hover:-translate-y-0.5 active:scale-[0.99]"
    >
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className={`block text-forest-300 ${EYEBROW}`}>{eyebrow}</span>
          <span className="mt-1 block font-display text-3xl leading-tight">{title}</span>
          <span className="mt-1.5 block text-[15px] leading-snug text-white/75">{body}</span>
        </span>
        <span className="-mr-2 hidden w-[7.75rem] shrink-0 scale-[0.88] min-[350px]:block min-[400px]:-mr-1 min-[400px]:w-36 min-[400px]:scale-100">{art}</span>
      </span>
      <span className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-paper px-6 text-[15px] font-semibold text-forest-900 transition-colors group-hover:bg-white">
        {cta} <Arrow />
      </span>
    </Link>
  );
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export default function Shelf() {
  const { ready, cards, saved } = useProgress();
  const now = useNow();
  useVoiceUnlock();
  const due = ready ? duePhraseIds(cards, now) : [];
  const next = ready ? upNext(cards) : undefined;
  const fresh = next ? nextPhrases(next.phrases, cards) : [];
  const met = metCount(cards);
  const mine = mineDeck(saved);

  const hand = (id: string | undefined) => {
    const phrase = id ? (getPhrase(id) ?? mine.phrases.find((p) => p.id === id)) : undefined;
    return phrase ? <Card key={phrase.id} front={<JapaneseFace phrase={phrase} />} /> : <Card key="back" front={<BackFace />} />;
  };

  const learn = next && {
    href: `/dashboard/phrases/${next.id}/learn`,
    title: next.title,
    cta: `Learn ${plural(fresh.length, "new phrase")}`,
  };

  return (
    <div className="px-5 pt-12 pb-6">
      <Reveal className="mb-6">
        <p className={`text-forest-500 ${EYEBROW}`}>Phrase cards</p>
        <h1 className="mt-1 font-display text-[2.15rem] leading-[1.12]">
          Start with{" "}
          <span lang="ja" className="font-jp text-[0.86em] font-semibold whitespace-nowrap">
            すみません
          </span>
          . <span className="block">End with proverbs.</span>
        </h1>
      </Reveal>

      <Reveal order={1} className="min-h-[14.75rem]">
        {!ready ? null : due.length ? (
          <>
            <NextCard
              href="/dashboard/phrases/review"
              eyebrow="Ready to review"
              title={due.length === 1 ? "A phrase is coming back" : `${due.length} phrases are coming back`}
              body="Hear them, then say them from memory."
              cta="Start the review"
              art={<Fan width={70} cards={[hand(due[1]), hand(due[2]), hand(due[0])]} />}
            />
            {learn && (
              <Link href={learn.href} className="group mt-3 flex min-h-12 items-center justify-between rounded-2xl border border-rule bg-white px-4 py-3 text-[15px] font-semibold shadow-[0_1px_0_var(--color-rule)] transition-[border-color,box-shadow] hover:border-forest-300 hover:shadow-card">
                <span>
                  {learn.cta} <span className="font-normal text-ink-soft">from {learn.title}</span>
                </span>
                <Arrow className="shrink-0 text-forest-700" />
              </Link>
            )}
          </>
        ) : learn ? (
          <NextCard
            href={learn.href}
            eyebrow={met ? "Up next" : "Start here"}
            title={learn.title}
            body={next.blurb}
            cta={learn.cta}
            art={<Fan width={70} cards={[hand(undefined), hand(undefined), hand(fresh[0]?.id)]} />}
          />
        ) : (
          <NextCard
            href="/dashboard/phrases/karuta"
            eyebrow="All caught up"
            title="You've met every phrase"
            body="Keep your ear quick with a round of karuta."
            cta="Play karuta"
            art={<Fan width={70} cards={[hand("neko-no-te"), hand("ichigo-ichie"), hand("sumimasen")]} />}
          />
        )}
      </Reveal>

      {met >= 4 && (
        <Reveal order={2} className="mt-3">
          <ImmerseRow href="/dashboard/phrases/karuta" glyph="札" title="Karuta" body="Hear a phrase, grab its card" />
        </Reveal>
      )}

      <div className="mt-8 space-y-9">
        {STAGES.map((stage, i) => (
          <Reveal key={stage.id} order={i + 2}>
            <section aria-labelledby={`stage-${stage.id}`}>
              <h2 id={`stage-${stage.id}`} className="flex items-baseline gap-2 font-display text-2xl">
                {stage.title}
                <span lang="ja" className="font-jp text-sm font-semibold text-forest-500">
                  {stage.titleJa}
                </span>
              </h2>
              <p className="mb-4 text-sm text-ink-soft">{stage.blurb}</p>
              <div className="grid grid-cols-3 gap-x-4">
                {decksInStage(stage.id).map((d) => (
                  <DeckTile key={d.id} deck={d} holds={holdsOf(d.phrases, cards)} />
                ))}
              </div>
            </section>
          </Reveal>
        ))}

        {mine.phrases.length > 0 && (
          <section aria-labelledby="mine">
            <h2 id="mine" className="flex items-baseline gap-2 font-display text-2xl">
              {mine.title}
              <span lang="ja" className="font-jp text-sm font-semibold text-shu">
                {mine.titleJa}
              </span>
            </h2>
            <p className="mb-4 text-sm text-ink-soft">{mine.blurb}</p>
            <Link href="/dashboard/phrases/mine" className="group flex items-center gap-4 rounded-2xl border border-rule bg-white p-4 shadow-[0_1px_0_var(--color-rule)] transition-[border-color,box-shadow] hover:border-forest-300 hover:shadow-card">
              <span className="w-28 shrink-0">
                <Fan width={54} cards={mine.phrases.slice(0, 3).map((p) => hand(p.id))} />
              </span>
              <span className="min-w-0 flex-1 font-semibold">{plural(mine.phrases.length, "card")}</span>
              <Arrow className="shrink-0 text-ink-soft group-hover:text-forest-700" />
            </Link>
          </section>
        )}
      </div>

      <p className="mt-10 text-center text-xs text-ink-soft">The voices are computer-made, with VOICEVOX Nemo.</p>
    </div>
  );
}
