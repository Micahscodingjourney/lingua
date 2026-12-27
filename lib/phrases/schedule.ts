/**
 * Spaced repetition for phrases. Pure, and shared by the phone and the server:
 * the phone uses it to work offline, the server to keep the record.
 *
 * Every phrase has two FSRS cards. `hear` is understanding it by ear, `say` is
 * producing it out loud. People are usually far ahead on one of them, so each
 * keeps its own schedule.
 */
import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade, type State } from "ts-fsrs";

export type PhraseSkill = "hear" | "say";
export const PHRASE_SKILLS: readonly PhraseSkill[] = ["hear", "say"];

/** One FSRS card. Times are milliseconds since 1970. */
export interface PhraseCard {
  due: number;
  stability: number;
  difficulty: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  /** 0 new, 1 learning, 2 review, 3 relearning. */
  state: 0 | 1 | 2 | 3;
  lastReview: number | null;
}

/** What a learner has on each phrase, by phrase id. */
export type PhraseCards = Record<string, Partial<Record<PhraseSkill, PhraseCard>>>;

/** One answer, as the learner gave it. Ratings are worked out from it, never sent. */
export interface PhraseAnswer {
  /** Made on the phone, so sending an answer twice counts once. */
  id: string;
  phraseId: string;
  skill: PhraseSkill;
  correct: boolean;
  /** Needed a second try, a slow replay, or built it from tiles instead of speaking. */
  helped: boolean;
  /** Karuta only: had the right card before the voice had finished. */
  early?: boolean;
  at: number;
}

const scheduler = fsrs(generatorParameters({ request_retention: 0.9, maximum_interval: 365, enable_fuzz: true, enable_short_term: true }));

/**
 * Early karuta grabs are the only Easy: with six or more cards out and the
 * phrase still being read, a guess almost never lands.
 */
export function ratingFor(a: Pick<PhraseAnswer, "correct" | "helped" | "early">): Grade {
  if (!a.correct) return Rating.Again;
  if (a.helped) return Rating.Hard;
  return a.early ? Rating.Easy : Rating.Good;
}

function toFsrs(c: PhraseCard): Card {
  return {
    due: new Date(c.due),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: 0,
    scheduled_days: c.scheduledDays,
    learning_steps: c.learningSteps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state as State,
    last_review: c.lastReview == null ? undefined : new Date(c.lastReview),
  } as Card;
}

function fromFsrs(c: Card): PhraseCard {
  return {
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    scheduledDays: c.scheduled_days,
    learningSteps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state as PhraseCard["state"],
    lastReview: c.last_review?.getTime() ?? null,
  };
}

/** The card after an answer. Pass no card for the first one. */
export function schedule(card: PhraseCard | undefined, answer: Pick<PhraseAnswer, "correct" | "helped" | "early" | "at">): PhraseCard {
  // Answers can arrive late or from a second phone, so time never runs backward for a card.
  const at = new Date(Math.max(answer.at, card?.lastReview ?? 0));
  const before = card ? toFsrs(card) : createEmptyCard(at);
  return fromFsrs(scheduler.next(before, at, ratingFor(answer)).card);
}

export const isDue = (card: PhraseCard | undefined, now: number): boolean => !!card && card.due <= now;

/** An answer moves progress on (and earns XP) when the phrase is new or due, not when it's drilled early. */
export const counts = (card: PhraseCard | undefined, at: number): boolean => !card || card.due <= at;

/** Apply answers in order. Returns new cards and leaves the input alone. */
export function applyAnswers(cards: PhraseCards, answers: readonly PhraseAnswer[]): PhraseCards {
  const next: PhraseCards = { ...cards };
  for (const a of [...answers].sort((x, y) => x.at - y.at)) next[a.phraseId] = { ...next[a.phraseId], [a.skill]: schedule(next[a.phraseId]?.[a.skill], a) };
  return next;
}

/** How well a phrase is held, for stamps and shelves. */
export type Hold = "new" | "met" | "known" | "kept";

/** Same bar as characters: a week or more between reviews. */
export const KEPT_MIN_DAYS = 7;

export function holdOf(card: Partial<Record<PhraseSkill, PhraseCard>> | undefined): Hold {
  if (!card?.hear && !card?.say) return "new";
  const both = PHRASE_SKILLS.map((s) => card[s]);
  if (both.every((c) => c?.state === 2 && c.scheduledDays >= KEPT_MIN_DAYS)) return "kept";
  return both.every((c) => c?.state === 2) ? "known" : "met";
}

/**
 * Due cards, longest overdue first. A phrase met by ear but never said, or the
 * other way round, is due on the skill it lacks, so leaving a round halfway
 * never strands it.
 */
export function dueCards(cards: PhraseCards, now: number): { phraseId: string; skill: PhraseSkill; due: number }[] {
  return Object.entries(cards)
    .flatMap(([phraseId, both]) => PHRASE_SKILLS.map((skill) => ({ phraseId, skill, due: both[skill]?.due ?? (both.hear ?? both.say)?.lastReview ?? Infinity })))
    .filter((c) => c.due <= now)
    .sort((a, b) => a.due - b.due);
}
