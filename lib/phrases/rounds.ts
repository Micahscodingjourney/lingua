/** What goes into each round of practice. Pure: pass `rng` to get the same round twice. */
import { splitMora, stripUnspoken, toMorae } from "../speech/kana.ts";
import { isSaved } from "./mine.ts";
import { holdOf, type PhraseCards } from "./schedule.ts";
import type { Phrase } from "./types.ts";

export type Rng = () => number;

/** New phrases per round: about four minutes, and few enough to hold in mind at once. */
export const ROUND_SIZE = 4;

export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const isNew = (p: Phrase, cards: PhraseCards) => holdOf(cards[p.id]) === "new";

/** The phrases a deck teaches next. */
export const nextPhrases = (phrases: readonly Phrase[], cards: PhraseCards): Phrase[] => phrases.filter((p) => isNew(p, cards)).slice(0, ROUND_SIZE);

const SMALL_WORDS = new Set("a an the i i'm i'll it it's its is to you your me my of in at on and or for this that's that be have so do don't".split(" "));
const keyWords = (s: string) => new Set((s.toLowerCase().match(/[a-z']+/g) ?? []).filter((w) => !SMALL_WORDS.has(w)));

/** Two meanings too close to tell apart on cards lying side by side, such as "Thank you" and "Thanks". */
export function tooAlike(a: Pick<Phrase, "meaning">, b: Pick<Phrase, "meaning">): boolean {
  const x = keyWords(a.meaning);
  const y = keyWords(b.meaning);
  const shared = [...x].filter((w) => y.has(w) || y.has(`${w}s`) || y.has(w.replace(/s$/, ""))).length;
  return shared > 0 && shared * 2 >= Math.min(x.size, y.size);
}

/** Cards laid out for karuta, and what the reader will say. */
export interface Field {
  cards: Phrase[];
  /** In the order they're read. A few may not be on the mat at all. */
  read: Phrase[];
}

export type FieldSize = 6 | 9;
/** Cards that are never read, so even the last one takes listening. */
const STRAYS = 2;
/** The most cards one round can read out. */
export const maxRead = (size: FieldSize): number => size - STRAYS;

const soundsOf = (p: Pick<Phrase, "reading">) => toMorae(stripUnspoken(p.reading)).map((m) => m.sound);

/**
 * How many beats it takes to tell a phrase from everything else on the mat.
 * Karuta players know this for every card and call it the kimariji.
 */
export function decidingBeat(phrase: Phrase, mat: readonly Phrase[]): number {
  const mine = soundsOf(phrase);
  const shared = mat.filter((p) => p.id !== phrase.id).map((p) => {
    const theirs = soundsOf(p);
    const n = mine.findIndex((s, i) => s !== theirs[i]);
    return n < 0 ? mine.length : n;
  });
  return Math.min(mine.length, Math.max(0, ...shared) + 1);
}

/**
 * Lay out `read` with cards from `pool` to choose between, in rows of three.
 * Half of those start like a card that will be read, which is what makes
 * karuta a listening game. Phrases from `absent` are read though they aren't
 * there: real karuta does that too, so nobody gets by on counting cards.
 */
export function dealKaruta(read: readonly Phrase[], pool: readonly Phrase[], { size: most = 9, absent = [] }: { size?: FieldSize; absent?: readonly Phrase[] } = {}, rng: Rng = Math.random): Field {
  const called = read.slice(0, maxRead(most));
  const size = called.length > maxRead(6) ? most : 6;
  const field = [...called];
  const fits = (p: Phrase) => field.every((f) => f.id !== p.id && !tooAlike(f, p));

  const spare = shuffle(pool, rng);
  const openings = new Set(called.map((p) => soundsOf(p)[0]));
  const alike = spare.filter((p) => openings.has(soundsOf(p)[0]));
  const other = spare.filter((p) => !openings.has(soundsOf(p)[0]));
  for (const p of spare.flatMap((_, i) => [alike[i], other[i]])) if (p && field.length < size && fits(p)) field.push(p);

  const missing = shuffle(absent, rng).filter(fits).slice(0, size === 9 ? 2 : 1);
  return { cards: shuffle(field, rng), read: shuffle([...called, ...missing], rng) };
}

/** Pieces to build a phrase from, for when the learner can't talk. */
export interface Tiles {
  /** The right pieces, in order. */
  answer: string[];
  /** Everything on the table, shuffled, with a few that don't belong. */
  table: string[];
}

export function tilesFor(phrase: Pick<Phrase, "words" | "reading">, others: readonly Pick<Phrase, "words" | "reading">[], rng: Rng = Math.random): Tiles {
  const words = (p: Pick<Phrase, "words">) => p.words.map((w) => stripUnspoken(w.text)).filter(Boolean);
  const beats = (p: Pick<Phrase, "reading">) => splitMora(stripUnspoken(p.reading));
  // A phrase of one or two words gives itself away, so those are built kana by kana.
  const split = words(phrase).length >= 3 ? words : beats;
  const answer = split(phrase);
  const strays = [...new Set(others.flatMap(split))].filter((t) => !answer.includes(t));
  return { answer, table: shuffle([...answer, ...shuffle(strays, rng).slice(0, Math.min(3, Math.max(2, 9 - answer.length)))], rng) };
}

/** A meaning as one of the guesses. Films write "the park", and beside "Dog" the article would give it away. */
export const asGuess = (meaning: string) => meaning.replace(/^the (\w)(?=\S*$)/i, (_, first: string) => first.toUpperCase());

/** How differently two meanings are built. "Dog" hides beside "Station", but not beside "See you tomorrow". */
function unlike(a: string, b: string): number {
  const [x, y] = [a, b].map((m) => asGuess(m.split("; ")[0]).toLowerCase().split(" "));
  return Math.abs(x.length - y.length) + ((x[0] === "to") === (y[0] === "to") ? 0 : 3);
}

/**
 * Three meanings to pick from. Deck phrases bring their own wrong answers. The
 * rest take those from `others` that are built most like the right one, with
 * the learner's own cards first.
 */
export function guessesFor(phrase: Phrase, others: readonly Pick<Phrase, "id" | "meaning">[], rng: Rng = Math.random): string[] {
  const wrong = phrase.guesses.filter(Boolean);
  const own = (p: Pick<Phrase, "id">) => (isSaved(p.id) ? 0 : 1);
  const likely = shuffle(others, rng)
    .filter((p) => p.id !== phrase.id)
    .sort((a, b) => unlike(a.meaning, phrase.meaning) - unlike(b.meaning, phrase.meaning) || own(a) - own(b));
  for (const p of likely) {
    if (wrong.length >= 2) break;
    if ([phrase.meaning, ...wrong].every((m) => m !== p.meaning && !tooAlike({ meaning: m }, p))) wrong.push(p.meaning);
  }
  return shuffle([phrase.meaning, ...wrong.slice(0, 2)], rng);
}
