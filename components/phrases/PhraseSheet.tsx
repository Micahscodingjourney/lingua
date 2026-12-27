"use client";

import Link from "next/link";
import { useEffect } from "react";
import type { Phrase } from "@/lib/phrases";
import { isSaved } from "@/lib/phrases/mine";
import { forgetCard, useProgress } from "@/lib/phrases/progress";
import { PHRASE_SKILLS, type PhraseSkill } from "@/lib/phrases/schedule";
import { useNow } from "@/lib/phrases/useNow";
import { when } from "@/lib/phrases/when";
import { Card, JapaneseFace } from "./Karuta";
import { Meaning, ToneTag } from "./MeetStep";
import { PhraseText, SoundLine } from "./PhraseText";
import { Sheet } from "./Sheet";
import { useVoice } from "./useVoice";
import { VoiceButtons } from "./VoiceButtons";

const SKILL: Record<PhraseSkill, string> = { hear: "By ear", say: "Out loud" };

function Details({ phrase, onClose }: { phrase: Phrase; onClose: () => void }) {
  const { cards, saved, prefs } = useProgress();
  const now = useNow();
  const voice = useVoice(phrase);
  const { play } = voice;
  const card = cards[phrase.id];
  const own = isSaved(phrase.id) ? saved.find((s) => s.text === phrase.text) : undefined;

  useEffect(() => {
    const t = setTimeout(() => void play(), 300);
    return () => clearTimeout(t);
  }, [play]);

  return (
    <div className="pb-safe-8 px-5 pt-6">
      <div className="flex items-center gap-5 pr-8">
        <span className="block w-24 shrink-0">
          <Card front={<JapaneseFace phrase={phrase} />} />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-2xl leading-tight text-balance">
            <Meaning of={phrase} />
          </h2>
          {!own && <ToneTag tone={phrase.tone} className="mt-2" />}
        </div>
      </div>

      <div className="mt-5 rounded-3xl border border-rule bg-white px-4 pt-5 pb-4 shadow-card">
        <PhraseText words={phrase.words} gloss={phrase.words.length > 1} />
        <div className="mt-4">
          <SoundLine id={phrase.id} words={phrase.words} lit={voice.lit} romaji={prefs.romaji} />
        </div>
        <VoiceButtons romaji voice={voice} className="mt-3" />
      </div>

      <div className="mt-5 space-y-3 text-[15px] leading-relaxed text-ink-soft">
        {phrase.literal && (
          <p>
            Word for word: <span className="text-ink">“{phrase.literal}”</span>
          </p>
        )}
        {phrase.note && <p>{phrase.note}</p>}
        {own?.source && (
          <Link href={`/dashboard/watch/${own.source.videoId}?t=${Math.floor(own.source.startMs / 1000)}`} className="block font-semibold text-forest-700 underline underline-offset-4">
            Hear it again in “{own.source.title}”
          </Link>
        )}
      </div>

      {card && (
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-rule pt-4">
          {PHRASE_SKILLS.map((skill) => {
            const at = card[skill];
            return (
              <div key={skill}>
                <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-forest-500">{SKILL[skill]}</dt>
                <dd className="mt-0.5 text-sm text-ink-soft">{at ? (at.due <= now ? "Ready to review" : `Back ${when(at.due, now)}`) : "Not tried yet"}</dd>
              </div>
            );
          })}
        </dl>
      )}

      {own && (
        <button
          type="button"
          onClick={() => {
            onClose();
            forgetCard(own.text);
          }}
          className="mt-4 min-h-11 text-sm font-medium text-shu underline-offset-4 hover:underline"
        >
          Remove this card
        </button>
      )}
    </div>
  );
}

/** Everything about one card: how it's built, how it sounds, and when it comes back. */
export function PhraseSheet({ phrase, onClose }: { phrase: Phrase | null; onClose: () => void }) {
  return (
    <Sheet open={!!phrase} onClose={onClose} label={phrase?.meaning ?? "Card"}>
      {phrase && <Details key={phrase.id} phrase={phrase} onClose={onClose} />}
    </Sheet>
  );
}
