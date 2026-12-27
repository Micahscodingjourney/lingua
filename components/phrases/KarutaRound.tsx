"use client";

import { useState } from "react";
import { EndScreen, TopBar } from "@/components/lingua/ui";
import { allPhrases, getPhrase, type Phrase } from "@/lib/phrases";
import { findPhrase, recordAnswer, useProgress, type PhraseProgress } from "@/lib/phrases/progress";
import { dealKaruta, maxRead, shuffle, type Field } from "@/lib/phrases/rounds";
import { counts, isDue } from "@/lib/phrases/schedule";
import { Card, EnglishFace, Fan, JapaneseFace } from "./Karuta";
import { fieldSize, KarutaGame, type Grab } from "./KarutaGame";

/** Fewer phrases than this and the game is just memory of where things lie. */
export const MIN_KARUTA = 4;

type Side = "English" | "日本語";

/** Due cards first, then a mix of everything met. `only` keeps what's read to one deck. */
function deal({ cards, saved }: PhraseProgress, only?: string): Field {
  const now = Date.now();
  const size = fieldSize();
  const met = Object.keys(cards)
    .filter((id) => cards[id].hear || cards[id].say)
    .flatMap((id) => findPhrase(id, saved) ?? [])
    .filter((p) => !only || p.deckId === only);
  const due = met.filter((p) => isDue(cards[p.id]?.hear, now));
  const rest = shuffle(met.filter((p) => !due.includes(p)));
  const read = [...due, ...rest].slice(0, maxRead(size));
  return dealKaruta(read, met.length > size + 2 ? met : [...met, ...allPhrases()], { size, absent: met.filter((p) => !read.includes(p)) });
}

function SideToggle({ side, onChange }: { side: Side; onChange: (s: Side) => void }) {
  return (
    <div role="group" aria-label="What the cards show" className="flex rounded-full bg-ink/[0.06] p-1 text-sm font-semibold">
      {(["English", "日本語"] as const).map((s) => (
        <button key={s} type="button" aria-pressed={side === s} onClick={() => onChange(s)} className={`min-h-9 rounded-full px-4 transition-colors ${side === s ? "bg-white text-ink shadow-[0_1px_3px_rgb(28_36_32/0.18)]" : "text-ink-soft hover:text-ink"}`}>
          <span lang={s === "日本語" ? "ja" : undefined}>{s}</span>
        </button>
      ))}
    </div>
  );
}

function Results({ grabs, onAgain }: { grabs: Grab[]; onAgain: () => void }) {
  const right = grabs.filter((g) => g.correct).length;
  const [best] = grabs.filter((g) => g.early && g.after).sort((a, b) => a.after! / a.beats - b.after! / b.beats);
  const phrase = best && getPhrase(best.phraseId);
  return (
    <EndScreen
      eyebrow="Karuta"
      title={right === grabs.length ? "Every card is yours" : `${right} of ${grabs.length} right`}
      body={
        phrase
          ? `Quickest hand: ${best.after} of ${best.beats} beats into “${phrase.meaning.split("; ")[0]}”.`
          : right === grabs.length
            ? "Next time, try to beat the voice to the end of the phrase."
            : "The ones you missed will come around again soon."
      }
      cta={{ label: "Play again", onClick: onAgain }}
      secondary={{ label: "Back to your phrases", href: "/dashboard/phrases" }}
    >
      {phrase && (
        <span className="mx-auto mt-2 block w-32">
          <Card front={<JapaneseFace phrase={phrase} />} />
        </span>
      )}
    </EndScreen>
  );
}

function Game({ start, deckId, side, setSide, onAgain }: { start: PhraseProgress; deckId?: string; side: Side; setSide: (s: Side) => void; onAgain: () => void }) {
  const [field] = useState(() => deal(start, deckId));
  const [part, setPart] = useState(0);
  const [started, setStarted] = useState(false);
  const [grabs, setGrabs] = useState<Grab[] | null>(null);
  const { cards } = useProgress();
  if (grabs) return <Results grabs={grabs} onAgain={onAgain} />;
  return (
    <div data-focus className="flex min-h-dvh flex-col">
      <TopBar progress={part} backHref={deckId ? `/dashboard/phrases/${deckId}` : "/dashboard/phrases"} />
      <div className="flex min-h-11 items-center justify-between px-5">
        <h1 className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">Karuta</h1>
        {!started && <SideToggle side={side} onChange={setSide} />}
      </div>
      <section className="pb-safe-8 flex flex-1 flex-col px-5 pt-2">
        <KarutaGame
          field={field}
          japanese={side === "日本語"}
          intro={`Look the cards over. When you hear a phrase, take its card.${field.read.every((p) => field.cards.includes(p)) ? "" : " Some won't be here."}`}
          onStart={() => setStarted(true)}
          onGrab={({ phraseId, correct, helped, early, absent }) => {
            // Matching sound to writing says nothing about knowing what it means, so only the English side counts.
            if (side === "English" && !absent && counts(cards[phraseId]?.hear, Date.now())) recordAnswer({ phraseId, skill: "hear", correct, helped, early });
          }}
          onProgress={(done, total) => setPart(done / total)}
          onFinish={setGrabs}
        />
      </section>
    </div>
  );
}

function TooFew() {
  const hand = ["sumimasen", "arigatou-gozaimasu", "ohayou-gozaimasu"].flatMap((id) => getPhrase(id) ?? []);
  return (
    <EndScreen
      eyebrow="Karuta"
      title="Learn a few cards first"
      body="Someone reads a phrase, you take its card. You need four cards on the mat to play."
      cta={{ label: "Learn your first four", href: "/dashboard/phrases/first-words/learn" }}
      secondary={{ label: "Back to your phrases", href: "/dashboard/phrases" }}
    >
      <Fan width={92} className="mt-2" cards={hand.map((p: Phrase, i) => <Card key={p.id} front={i === 1 ? <JapaneseFace phrase={p} /> : <EnglishFace phrase={p} />} />)} />
    </EndScreen>
  );
}

export default function KarutaRound({ deckId }: { deckId?: string }) {
  const progress = useProgress();
  const [round, setRound] = useState(0);
  const [side, setSide] = useState<Side>("English");
  if (!progress.ready) return <div data-focus className="min-h-dvh" />;
  const met = Object.keys(progress.cards).length;
  if (met < MIN_KARUTA && round === 0) return <TooFew />;
  return <Game key={round} start={progress} deckId={deckId} side={side} setSide={setSide} onAgain={() => setRound(round + 1)} />;
}
