/**
 * Spaced repetition for Lingua v2.
 *
 * Every character has two FSRS cards: `write` (blind writing) and `read`
 * (reading quiz). They are scheduled independently so each skill decays and
 * recovers on its own schedule. Rows map 1:1 onto the `reviews` table.
 */
import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type Grade,
} from "ts-fsrs";
import type { TraceGrade } from "./scoring";

export type Skill = "write" | "read";

/** A `reviews` row as stored in Postgres (snake_case, timestamps as ISO strings). */
export interface ReviewRow {
  user_id: string;
  character_id: string;
  skill: Skill;
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
}

/** Days a card must be scheduled out (in Review state) to count as "Learned". Mirrored by the DB view `learned_characters`. */
export const LEARNED_MIN_INTERVAL_DAYS = 7;

const scheduler = fsrs(
  generatorParameters({
    request_retention: 0.9,
    maximum_interval: 365,
    enable_fuzz: true,
    enable_short_term: true,
  }),
);

export function rowToCard(row: ReviewRow): Card {
  return {
    due: new Date(row.due),
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsed_days,
    scheduled_days: row.scheduled_days,
    learning_steps: row.learning_steps,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state as State,
    last_review: row.last_review ? new Date(row.last_review) : undefined,
  } as Card;
}

export function cardToRow(
  card: Card,
  key: { user_id: string; character_id: string; skill: Skill },
): ReviewRow {
  return {
    ...key,
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: (card as Card & { elapsed_days?: number }).elapsed_days ?? 0,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.toISOString() : null,
  };
}

export function newReviewRow(
  user_id: string,
  character_id: string,
  skill: Skill,
  now = new Date(),
): ReviewRow {
  return cardToRow(createEmptyCard(now), { user_id, character_id, skill });
}

/** Blind writing: the trace grade decides the FSRS rating. Hints shown (2+ misses on a stroke) cap it at Hard. */
export function ratingForWrite(grade: TraceGrade, hintsShown = 0): Grade {
  if (grade === "repeat") return Rating.Again;
  if (grade === "pass" || hintsShown > 0) return Rating.Hard;
  return Rating.Good;
}

/**
 * Reading quiz: wrong is Again. A typed answer that is right and quick
 * (< 3 s) is Easy. Pick-one answers cap at Good, since a fast guess among
 * four choices is right 25% of the time and Easy stretches intervals most.
 */
export function ratingForRead(correct: boolean, responseMs?: number, typed = false): Grade {
  if (!correct) return Rating.Again;
  if (typed && responseMs !== undefined && responseMs < 3000) return Rating.Easy;
  return Rating.Good;
}

export function gradeReview(row: ReviewRow, rating: Grade, now = new Date()): ReviewRow {
  const { card } = scheduler.next(rowToCard(row), now, rating);
  return cardToRow(card, row);
}

/** Pure check used both for unlock math and to mirror the `learned_characters` view. */
export function isSkillLearned(row: Pick<ReviewRow, "state" | "scheduled_days">): boolean {
  return row.state === State.Review && row.scheduled_days >= LEARNED_MIN_INTERVAL_DAYS;
}

/** A character is Learned when both its write and read cards are learned. */
export function learnedSet(rows: Pick<ReviewRow, "character_id" | "skill" | "state" | "scheduled_days">[]): Set<string> {
  const skills = new Map<string, Set<Skill>>();
  for (const r of rows) {
    if (!isSkillLearned(r)) continue;
    const s = skills.get(r.character_id) ?? new Set<Skill>();
    s.add(r.skill);
    skills.set(r.character_id, s);
  }
  const out = new Set<string>();
  for (const [id, s] of skills) if (s.has("write") && s.has("read")) out.add(id);
  return out;
}

/**
 * Order a set of due cards for one session: oldest due first, alternating
 * write and read, and never the same character twice in a row (so the read
 * card doesn't give away the answer to the write card just shown).
 */
export function orderReviewQueue<T extends Pick<ReviewRow, "character_id" | "skill" | "due">>(due: T[], limit = 50): T[] {
  // Compare as times: Postgres returns "+00:00" offsets, cardToRow returns "Z".
  const byDue = (a: T, b: T) => Date.parse(a.due) - Date.parse(b.due);
  const pools: Record<Skill, T[]> = {
    write: due.filter((r) => r.skill === "write").sort(byDue),
    read: due.filter((r) => r.skill === "read").sort(byDue),
  };
  const out: T[] = [];
  const firstDue = (r?: T) => (r ? Date.parse(r.due) : Infinity);
  let next: Skill = firstDue(pools.write[0]) <= firstDue(pools.read[0]) ? "write" : "read";
  while (out.length < limit && (pools.write.length || pools.read.length)) {
    const prev = out[out.length - 1]?.character_id;
    const order: Skill[] = [next, next === "write" ? "read" : "write"];
    let picked: T | undefined;
    for (const skill of order) {
      const idx = pools[skill].findIndex((r) => r.character_id !== prev);
      if (idx >= 0) {
        picked = pools[skill].splice(idx, 1)[0];
        break;
      }
    }
    // Only cards of the previous character remain: take one anyway.
    picked ??= (pools[next].shift() ?? pools[next === "write" ? "read" : "write"].shift())!;
    out.push(picked);
    next = picked.skill === "write" ? "read" : "write";
  }
  return out;
}
