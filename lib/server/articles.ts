/**
 * Easy-Japanese news articles written by Lingua from public facts.
 *
 * Articles are never copied: Claude writes them fresh from a fact sheet, and
 * `copiedRuns` flags any stretch of text shared with a source so an admin
 * can rewrite it before approval. Learners see a version once they know at
 * least READABLE_COVERAGE of its characters (get_reading_feed in SQL;
 * `coverage` mirrors it).
 */

export const ARTICLE_TIERS = ["beginner", "intermediate", "advanced"] as const;
export type ArticleTier = (typeof ARTICLE_TIERS)[number];

export const ARTICLE_TOPICS = ["society", "weather", "science", "sports", "culture", "life"] as const;

/** Research on reading in a second language: ~95% known is the floor for comprehension, 98% is comfortable. */
export const READABLE_COVERAGE = 0.95;
export const COMFORTABLE_COVERAGE = 0.98;

/** One piece of article text. Content words carry a reading and meaning for furigana and tap-to-gloss. */
export interface ArticleToken {
  text: string;
  reading?: string;
  meaning?: string;
}

export interface ArticleSource {
  outlet: string;
  title: string;
  url: string;
}

/** Title + body as plain text. Matches article_text() in SQL. */
export function articleText(title: string, tokens: ArticleToken[]): string {
  return title + tokens.map((t) => t.text).join("");
}

/** Share of character occurrences the learner knows; unknown glyphs always count against. Mirrors article_coverage(). */
export function coverage(counts: Record<string, number>, unknownGlyphs: number, learned: Set<string>): number {
  let total = unknownGlyphs;
  let known = 0;
  for (const [id, n] of Object.entries(counts)) {
    total += n;
    if (learned.has(id)) known += n;
  }
  return total === 0 ? 1 : Math.round((known / total) * 10000) / 10000;
}

/** Strip spaces and punctuation so shared runs reflect wording, not formatting. */
function letters(s: string): string {
  return s.normalize("NFKC").replace(/[\s\p{P}\p{S}]/gu, "");
}

/**
 * Stretches of at least `min` characters that appear in both texts, longest
 * first and without overlaps. Japanese has no spaces, so 8+ shared
 * characters in a row usually means a phrase was reused, not just a name.
 * Names and numbers can trip it: the admin decides.
 */
export function copiedRuns(draft: string, source: string, min = 8): string[] {
  const a = letters(draft);
  const b = letters(source);
  if (a.length < min || b.length < min) return [];
  const seeds = new Set<string>();
  for (let i = 0; i + min <= b.length; i++) seeds.add(b.slice(i, i + min));
  const runs: string[] = [];
  let i = 0;
  while (i + min <= a.length) {
    if (!seeds.has(a.slice(i, i + min))) {
      i++;
      continue;
    }
    // extend the match as far as it still appears in the source
    let end = i + min;
    while (end < a.length && b.includes(a.slice(i, end + 1))) end++;
    runs.push(a.slice(i, end));
    i = end;
  }
  return runs.sort((x, y) => y.length - x.length);
}

/** Fraction of the draft's letters that sit inside copied runs, for a quick "too close" flag. */
export function copiedShare(draft: string, sources: string[], min = 8): number {
  const total = letters(draft).length;
  if (!total) return 0;
  const runs = sources.flatMap((s) => copiedRuns(draft, s, min));
  const covered = new Set<number>();
  const a = letters(draft);
  for (const r of runs) {
    let from = 0;
    for (;;) {
      const at = a.indexOf(r, from);
      if (at < 0) break;
      for (let k = at; k < at + r.length; k++) covered.add(k);
      from = at + 1;
    }
  }
  return covered.size / total;
}

/** Drafts with more than this share of copied text are blocked from approval until rewritten. */
export const MAX_COPIED_SHARE = 0.1;

/** A token as the reader gets it: furigana only where the learner doesn't know a kanji yet. */
export interface ReaderToken {
  text: string;
  /** Reading to show above the word (only when it has an unlearned kanji). */
  furigana?: string;
  /** Reading for the tap-to-gloss card. */
  reading?: string;
  meaning?: string;
  /** Every character of the word is learned: highlight it as "you can read this". */
  known: boolean;
}

const KANJI = /\p{Script=Han}/u;

/**
 * Mark which tokens the learner can read. `ids` splits a word into character
 * ids (linkCharacters from tagging.ts); glyphs outside Lingua count as unknown.
 */
export function toReaderTokens(
  tokens: ArticleToken[],
  learned: Set<string>,
  ids: (text: string) => { character_ids: string[]; missing: string[] },
): ReaderToken[] {
  return tokens.map((t) => {
    const { character_ids, missing } = ids(t.text);
    const known = missing.length === 0 && character_ids.length > 0 && character_ids.every((id) => learned.has(id));
    const hasKanji = KANJI.test(t.text);
    return {
      text: t.text,
      known,
      ...(hasKanji && !known && t.reading ? { furigana: t.reading } : {}),
      ...(t.reading ? { reading: t.reading } : {}),
      ...(t.meaning ? { meaning: t.meaning } : {}),
    };
  });
}
