"use client";

/**
 * The cards themselves, drawn like karuta: cream paper wrapped in green, text
 * running down the card. The rarer the deck, the more gold in the paper.
 */
import { motion, useReducedMotion } from "framer-motion";
import type { CSSProperties, ReactNode } from "react";
import { cornerKana, getDeck, type Deck, type Phrase, type StageId } from "@/lib/phrases";
import type { Hold } from "@/lib/phrases/schedule";
import { hasKanji } from "@/lib/speech/kana";

export type Paper = StageId | "mine";

export const paperOf = (p: Pick<Phrase, "deckId">): Paper => getDeck(p.deckId)?.stage ?? "mine";

/** Flecks of gold leaf, scattered from two corners. */
const GOLD: Partial<Record<Paper, string>> = {
  people: "/textures/sunago-1.svg",
  feeling: "/textures/sunago-2.svg",
  rare: "/textures/sunago-3.svg",
};

/** The learner's own cards are wrapped in red instead. */
const edgeOf = (paper: Paper) => (paper === "mine" ? "border-shu" : "border-forest-700");

const SHEET = "absolute inset-0 overflow-hidden rounded-[6cqw] border-[3.4cqw] bg-[#fdfaf0]";

/** `clear` keeps the gold away from the middle, where fine print goes. */
function goldStyle(paper: Paper, clear = false): CSSProperties | undefined {
  const url = GOLD[paper];
  return url ? { backgroundImage: `${clear ? "radial-gradient(ellipse 62% 34% at 50% 50%, #fdfaf0 62%, transparent), " : ""}url(${url})`, backgroundSize: "cover" } : undefined;
}

/** Space for text on a card, in hundredths of its width. */
const COLUMN_HEIGHT = 112;
const COLUMNS_WIDTH = 74;

/** Characters that can't open a column, or shouldn't close one. */
const NOT_FIRST = /[ゃゅょぁぃぅぇぉっャュョァィゥェォッーん。、！？」…]/;
const NOT_LAST = /[っッ「]/;

/** Break a long word in two: before a kanji if there's one near the middle, else at the middle. */
function halves(word: string): string[] {
  if (word.length <= 6) return [word];
  const mid = Math.ceil(word.length / 2);
  const cuts = [0, -1, 1, -2, 2].map((d) => mid + d).filter((i) => i > 1 && i < word.length - 1 && !NOT_FIRST.test(word[i]) && !NOT_LAST.test(word[i - 1]));
  const cut = cuts.find((i) => hasKanji(word[i]) && !hasKanji(word[i - 1])) ?? cuts[0] ?? mid;
  return [...halves(word.slice(0, cut)), ...halves(word.slice(cut))];
}

/** Words with whatever leans on them (は, です, ？), so columns break between them. */
function units(p: Pick<Phrase, "words">): string[] {
  const out: string[] = [];
  for (const w of p.words) {
    const text = w.text.replace(/。$/, "");
    if (out.length && !w.meaning) out[out.length - 1] += text;
    else out.push(...halves(text));
  }
  return out.filter(Boolean);
}

/** The largest type that fits, filling columns the way a brush would: top to bottom, word by word. */
function setType(parts: string[]): { size: number; columns: string[] } {
  for (let size = 24; size > 10; size -= 0.5) {
    const room = Math.floor(COLUMN_HEIGHT / size);
    const columns: string[] = [];
    for (const part of parts) {
      const last = columns.length - 1;
      if (last >= 0 && (columns[last] + part).length <= room) columns[last] += part;
      else columns.push(part);
    }
    if (columns.every((c) => c.length <= room) && columns.length * size * 1.28 <= COLUMNS_WIDTH) return { size, columns };
  }
  return { size: 10, columns: [parts.join("")] };
}

function Pips({ hold }: { hold: Hold }) {
  const n = { new: 0, met: 1, known: 2, kept: 3 }[hold];
  if (!n) return null;
  return (
    <span className="absolute right-[7cqw] bottom-[7cqw] flex gap-[2.5cqw]" aria-hidden="true">
      {[1, 2, 3].map((i) => (
        <span key={i} className={`h-[5cqw] w-[5cqw] rounded-full ${i > n ? "bg-ink/10" : hold === "kept" ? "bg-kin" : "bg-forest-500"}`} />
      ))}
    </span>
  );
}

/** Japanese side: the phrase in columns, its first kana as a seal in the corner. */
export function JapaneseFace({ phrase, hold }: { phrase: Phrase; hold?: Hold }) {
  const paper = paperOf(phrase);
  const { size, columns } = setType(units(phrase));
  return (
    <span className={`${SHEET} ${edgeOf(paper)}`} style={goldStyle(paper)}>
      <span lang="ja" className="font-jp absolute inset-0 flex flex-row-reverse items-start justify-center pt-[11cqw] font-semibold text-ink" style={{ fontSize: `${size}cqw` }}>
        {columns.map((c, i) => (
          <span key={i} className="leading-[1.28] whitespace-nowrap [writing-mode:vertical-rl]">
            {c}
          </span>
        ))}
      </span>
      <span lang="ja" aria-hidden="true" className="font-jp absolute bottom-[5cqw] left-[5cqw] grid h-[19cqw] w-[19cqw] place-items-center rounded-full bg-shu text-[11cqw] leading-none font-semibold text-white">
        {cornerKana(phrase)}
      </span>
      {hold && <Pips hold={hold} />}
    </span>
  );
}

/** English side, for hearing Japanese and finding what it means. */
export function EnglishFace({ phrase }: { phrase: Phrase }) {
  const paper = paperOf(phrase);
  const [main, ...rest] = phrase.meaning.split("; ");
  const n = main.length;
  const size = n <= 10 ? 17 : n <= 20 ? 14.5 : n <= 30 ? 12.8 : 11.6;
  return (
    <span className={`${SHEET} ${edgeOf(paper)}`} style={goldStyle(paper, true)}>
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-[4cqw] px-[7cqw] text-center text-balance">
        <span className="font-display leading-[1.14] text-ink" style={{ fontSize: `${size}cqw` }}>
          {main}
        </span>
        {rest.length > 0 && <span className="text-[max(10cqw,10px)] leading-[1.2] text-ink-soft">{rest.join("; ")}</span>}
      </span>
    </span>
  );
}

/** The top card of a deck that's been opened. */
export function DeckFace({ deck }: { deck: Deck }) {
  return (
    <span className={`${SHEET} ${edgeOf(deck.stage)}`} style={goldStyle(deck.stage)}>
      <span lang="ja" className="font-jp absolute inset-0 grid place-items-center pb-[4cqw] text-[52cqw] leading-none font-semibold text-ink">
        {deck.glyph}
      </span>
    </span>
  );
}

/** Face down: green paper with the hemp-leaf pattern. `label` pastes a title strip on it, like the cover of an old book. */
export function BackFace({ paper = "everyday", label }: { paper?: Paper; label?: string }) {
  const rare = paper === "rare" || paper === "feeling";
  return (
    <span className="absolute inset-0 overflow-hidden rounded-[6cqw] bg-forest-700">
      <span
        className={`absolute inset-0 ${rare ? "bg-kin/55" : "bg-white/20"}`}
        style={{ maskImage: "url(/textures/asanoha.svg)", WebkitMaskImage: "url(/textures/asanoha.svg)", maskSize: "26cqw auto", WebkitMaskSize: "26cqw auto", maskPosition: "center", WebkitMaskPosition: "center" }}
      />
      <span className={`absolute inset-[4.5cqw] rounded-[3.5cqw] border-[0.9cqw] ${rare ? "border-kin/60" : "border-white/25"}`} />
      {label && (
        <span
          lang="ja"
          className="font-jp absolute top-[13cqw] left-[13cqw] flex max-h-[110cqw] items-center justify-center bg-[#fdfaf0] px-[3.5cqw] py-[6cqw] text-[12.5cqw] leading-[1.35] font-semibold whitespace-nowrap text-ink shadow-[0_1px_2px_rgb(18_48_31/0.35)] [writing-mode:vertical-rl]"
          style={goldStyle(paper)}
        >
          {label}
        </span>
      )}
    </span>
  );
}

/** A card with two sides. Its size comes from the width of whatever holds it. */
export function Card({ front, back, flipped = false, className = "" }: { front: ReactNode; back?: ReactNode; flipped?: boolean; className?: string }) {
  const still = useReducedMotion();
  return (
    <span className={`@container relative block aspect-[52/73] w-full [perspective:900px] ${className}`}>
      <motion.span
        className="absolute inset-0 block rounded-[6cqw] [transform-style:preserve-3d]"
        initial={false}
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={still ? { duration: 0 } : { type: "spring", stiffness: 190, damping: 22 }}
      >
        <span className="absolute inset-0 rounded-[6cqw] shadow-[0_1px_1px_rgb(28_36_32/0.12),0_7px_14px_-8px_rgb(28_36_32/0.45)] [backface-visibility:hidden]" aria-hidden={flipped || undefined}>
          {front}
        </span>
        {back && (
          <span className="absolute inset-0 [transform:rotateY(180deg)] rounded-[6cqw] shadow-[0_1px_1px_rgb(28_36_32/0.12),0_7px_14px_-8px_rgb(28_36_32/0.45)] [backface-visibility:hidden]" aria-hidden={!flipped || undefined}>
            {back}
          </span>
        )}
      </motion.span>
    </span>
  );
}

/** A few cards held like a hand, for headers and end screens. */
export function Fan({ cards, width = 92, className = "" }: { cards: ReactNode[]; width?: number; className?: string }) {
  const still = useReducedMotion();
  const mid = (cards.length - 1) / 2;
  return (
    <span className={`relative block ${className}`} style={{ height: width * 1.62 }} aria-hidden="true">
      {cards.map((c, i) => (
        <motion.span
          key={i}
          className="absolute top-2 left-1/2 block origin-[50%_130%]"
          style={{ width, marginLeft: -width / 2 }}
          initial={still ? false : { rotate: 0, x: 0, y: 18, opacity: 0 }}
          animate={{ rotate: (i - mid) * 11, x: (i - mid) * width * 0.34, y: Math.abs(i - mid) * 3, opacity: 1 }}
          transition={{ type: "spring", stiffness: 120, damping: 15, delay: still ? 0 : 0.08 + i * 0.07 }}
        >
          {c}
        </motion.span>
      ))}
    </span>
  );
}
