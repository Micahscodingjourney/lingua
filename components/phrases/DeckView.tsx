"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ImmerseRow } from "@/components/lingua/ImmerseCard";
import { Arrow, ButtonLink, TopBar } from "@/components/lingua/ui";
import { haptic } from "@/lib/native/haptics";
import { getDeck, STAGES, type Phrase } from "@/lib/phrases";
import { useProgress } from "@/lib/phrases/progress";
import { takesOf } from "@/lib/phrases/recordings";
import { nextPhrases } from "@/lib/phrases/rounds";
import { holdsOf, mineDeck } from "@/lib/phrases/shelf";
import { playJapanese } from "@/lib/speech";
import { BackFace, Card, JapaneseFace, paperOf } from "./Karuta";
import { MIN_KARUTA } from "./KarutaRound";
import { PhraseSheet } from "./PhraseSheet";
import { useVoiceUnlock } from "./useVoice";

/** One deck laid out on the mat: cards you've met face up, the rest face down. */
export default function DeckView({ deckId }: { deckId: string }) {
  const { cards, saved } = useProgress();
  const still = useReducedMotion();
  const [open, setOpen] = useState<Phrase | null>(null);
  const [peeked, setPeeked] = useState<string[]>([]);
  useVoiceUnlock();

  const own = deckId === "mine";
  const deck = getDeck(deckId) ?? mineDeck(saved);
  const holds = holdsOf(deck.phrases, cards);
  const met = holds.filter((h) => h !== "new").length;
  const fresh = nextPhrases(deck.phrases, cards);
  const stage = STAGES.find((s) => s.id === deck.stage)!;
  const talk = deck.dialogue.lines.length > 0;
  const base = `/dashboard/phrases/${deck.id}`;

  const tap = (p: Phrase, faceUp: boolean) => {
    if (faceUp) return setOpen(p);
    // A face-down card turns over and says itself. Tap again for the details.
    haptic("tick");
    setPeeked([...peeked, p.id]);
    playJapanese({ text: p.text, src: takesOf(p.id)[0]?.src });
  };

  return (
    <div data-focus className="flex min-h-dvh flex-col">
      <TopBar progress={deck.phrases.length ? met / deck.phrases.length : 0} count={`${met} / ${deck.phrases.length}`} backHref="/dashboard/phrases" />
      <div className="flex-1 px-5 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">{own ? "Saved by you" : `${stage.title} · Deck ${deck.step} of 12`}</p>
        <h1 className="mt-1 font-display text-4xl leading-tight">{deck.title}</h1>
        <p className="mt-1 text-ink-soft">{deck.blurb}</p>

        {fresh.length > 0 && !own && <p className="mt-5 text-sm text-ink-soft">New cards lie face down. Tap one to peek.</p>}
        <div className={`${fresh.length > 0 && !own ? "mt-3" : "mt-6"} grid grid-cols-3 gap-x-3 gap-y-3.5`}>
          {deck.phrases.map((p, i) => {
            const faceUp = holds[i] !== "new" || peeked.includes(p.id) || own;
            return (
              <motion.button
                key={p.id}
                type="button"
                initial={still ? false : { opacity: 0, y: 22, rotate: ((i % 3) - 1) * 4 }}
                animate={{ opacity: 1, y: 0, rotate: 0 }}
                transition={{ delay: 0.035 * i, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                whileTap={{ scale: 0.96 }}
                onClick={() => tap(p, faceUp)}
                aria-label={faceUp ? `${p.text}: ${p.meaning}` : `Card ${i + 1}, face down`}
                className="rounded-[7px]"
              >
                <Card front={<BackFace paper={paperOf(p)} />} back={<JapaneseFace phrase={p} hold={holds[i]} />} flipped={faceUp} />
              </motion.button>
            );
          })}
        </div>

        <ul className="mt-7 space-y-3">
          {talk && (
            <li>
              <ImmerseRow href={`${base}/talk`} glyph="話" title={deck.dialogue.title} body="A short conversation you're part of" />
            </li>
          )}
          {met >= MIN_KARUTA && (
            <li>
              <ImmerseRow href={`/dashboard/phrases/karuta?deck=${deck.id}`} glyph="札" title="Karuta with this deck" body="Hear a phrase, grab its card" />
            </li>
          )}
        </ul>
      </div>

      {(fresh.length > 0 || talk) && (
        <div className="pb-safe sticky bottom-0 bg-gradient-to-t from-paper via-paper/95 to-transparent px-5 pt-6">
          <ButtonLink href={fresh.length ? `${base}/learn` : `${base}/talk`} className="group mb-5 w-full">
            {fresh.length ? `Learn ${fresh.length} new ${fresh.length === 1 ? "phrase" : "phrases"}` : "Have the conversation"} <Arrow />
          </ButtonLink>
        </div>
      )}
      <PhraseSheet phrase={open} onClose={() => setOpen(null)} />
    </div>
  );
}
