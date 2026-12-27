/**
 * Decide whether what the recogniser heard is the phrase we asked for.
 *
 * Recognisers answer in ordinary Japanese spelling, so the same sounds come
 * back as 下さい or ください, 雨 or 飴. Everything is compared by sound:
 * kanji are read with the phrase's own word list first, and a caller can pass
 * dictionary readings (`kana`) for anything left over.
 *
 * The phrase may sit inside a longer sentence, so words before and after it
 * cost nothing.
 */
import { hasKanji, isLightBeat, moraDistance, stripUnspoken, toHiragana, toMorae, type Mora } from "./kana.ts";

export interface SpokenTarget {
  /** As written: お水をください */
  text: string;
  /** In kana: おみずをください */
  reading: string;
  /** Other spellings or wordings that count as right. */
  accept?: string[];
  /** Word readings, used to read kanji the recogniser wrote. */
  words?: { text: string; reading?: string }[];
}

export type Verdict = "match" | "close" | "miss";

export interface SpokenMatch {
  /** 0 to 1: share of the phrase's beats that were heard. */
  score: number;
  verdict: Verdict;
  /** One entry per beat of the reading, in order, for showing what landed. */
  units: { kana: string; hit: boolean }[];
  /** The alternative this result is based on, as the recogniser wrote it. */
  heard: string;
  /** Kanji were left that we couldn't read: look them up, pass `kana`, and match again. */
  unread: boolean;
}

const MATCH_AT = 0.86;
const CLOSE_AT = 0.6;

/** Spellings recognisers like to use for words that phrases usually write in kana. */
const COMMON_READINGS: Record<string, string> = {
  下さい: "ください",
  有難う: "ありがとう",
  有り難う: "ありがとう",
  御座い: "ござい",
  頂き: "いただき",
  戴き: "いただき",
  頂け: "いただけ",
  致し: "いたし",
  出来: "でき",
  宜しく: "よろしく",
  宜しい: "よろしい",
  美味し: "おいし",
  一緒: "いっしょ",
  大丈夫: "だいじょうぶ",
  今日: "きょう",
  明日: "あした",
  昨日: "きのう",
  今朝: "けさ",
  今年: "ことし",
  私: "わたし",
  何処: "どこ",
  此処: "ここ",
  貴方: "あなた",
  沢山: "たくさん",
  御免: "ごめん",
  分か: "わか",
  解り: "わかり",
  解る: "わかる",
  解っ: "わかっ",
  判り: "わかり",
  判る: "わかる",
  判っ: "わかっ",
  無い: "ない",
  無理: "むり",
  良い: "いい",
  良かっ: "よかっ",
  言う: "いう",
  言っ: "いっ",
  所: "ところ",
  時: "とき",
  事: "こと",
  物: "もの",
};

/** Replace every known spelling with its reading, longest spelling first. */
function readKanji(raw: string, target: SpokenTarget): string {
  const known = new Map<string, string>(Object.entries(COMMON_READINGS));
  for (const w of target.words ?? []) if (w.reading && hasKanji(w.text)) known.set(stripUnspoken(w.text), w.reading);
  if (hasKanji(target.text)) known.set(stripUnspoken(target.text), target.reading);
  const spellings = [...known.keys()].sort((a, b) => b.length - a.length);
  let out = "";
  for (let i = 0; i < raw.length; ) {
    // 事 is こと on its own but not in 仕事, so a lone kanji only counts away from other kanji.
    const lone = !hasKanji(raw[i - 1] ?? "") && !hasKanji(raw[i + 1] ?? "");
    const hit = spellings.find((s) => raw.startsWith(s, i) && (s.length > 1 || lone));
    out += hit ? known.get(hit)! : raw[i];
    i += hit ? hit.length : 1;
  }
  return out;
}

/**
 * Line the phrase up with the best stretch of what was heard. Skipping words
 * before or after the phrase is free; every other gap or wrong beat costs.
 */
function align(want: Mora[], got: Mora[]): { cost: number; hits: boolean[] } {
  const n = want.length;
  const m = got.length;
  const skipWant = (i: number) => (isLightBeat(want, i) ? 0.5 : 1);
  const skipGot = (j: number) => (isLightBeat(got, j) ? 0.5 : 1);
  const cost: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 1; i <= n; i++) cost[i][0] = cost[i - 1][0] + skipWant(i - 1);
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      cost[i][j] = Math.min(
        cost[i - 1][j - 1] + moraDistance(want[i - 1].sound, got[j - 1].sound),
        cost[i - 1][j] + skipWant(i - 1),
        cost[i][j - 1] + skipGot(j - 1),
      );

  let j = 0;
  for (let k = 1; k <= m; k++) if (cost[n][k] < cost[n][j]) j = k;
  const total = cost[n][j];

  const hits = new Array<boolean>(n).fill(false);
  let i = n;
  while (i > 0) {
    const step = j > 0 ? moraDistance(want[i - 1].sound, got[j - 1].sound) : Infinity;
    if (j > 0 && cost[i][j] === cost[i - 1][j - 1] + step) {
      hits[i - 1] = step === 0;
      i--;
      j--;
    } else if (cost[i][j] === cost[i - 1][j] + skipWant(i - 1)) i--;
    else j--;
  }
  return { cost: total, hits };
}

const EMPTY = (units: Mora[]): SpokenMatch => ({
  score: 0,
  verdict: "miss",
  units: units.map((u) => ({ kana: u.kana, hit: false })),
  heard: "",
  unread: false,
});

/**
 * @param heard every alternative the recogniser gave, best first. Works on interim text too.
 * @param kana optional dictionary readings, one per entry of `heard`.
 */
export function matchSpoken(target: SpokenTarget, heard: string[], kana: string[] = []): SpokenMatch {
  const units = toMorae(stripUnspoken(target.reading));
  let best = EMPTY(units);
  if (!units.length) return best;

  // Another accepted wording is as good as the phrase itself, whatever its length.
  const spellings = [target.text, target.reading, ...(target.accept ?? [])].map((s) => toHiragana(stripUnspoken(s))).filter(Boolean);

  heard.forEach((raw, i) => {
    const text = stripUnspoken(raw);
    if (!text) return;
    if (spellings.some((s) => toHiragana(text).includes(s))) {
      if (best.score < 1) best = { score: 1, verdict: "match", units: units.map((u) => ({ kana: u.kana, hit: true })), heard: raw, unread: false };
      return;
    }
    const readings = [readKanji(text, target)];
    if (kana[i]) readings.push(stripUnspoken(kana[i]));
    for (const reading of readings) {
      const { cost, hits } = align(units, toMorae(toHiragana(reading)));
      const score = Math.max(0, 1 - cost / units.length);
      if (score > best.score || (!best.heard && score === best.score))
        best = {
          score,
          verdict: score >= MATCH_AT ? "match" : score >= CLOSE_AT ? "close" : "miss",
          units: units.map((u, k) => ({ kana: u.kana, hit: hits[k] })),
          heard: raw,
          unread: hasKanji(reading),
        };
    }
  });
  return best;
}
