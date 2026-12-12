// Scoring for the sign-tagging eval. Pure functions, no I/O.

export type Box = { x: number; y: number; w: number; h: number };
export type Word = { text: string; reading: string; meaning: string; bbox: Box };
export type Label = {
  id: string;
  file: string;
  width: number;
  height: number;
  category: string;
  full_text: string;
  words: Word[];
};
export type Prediction = { full_text: string; category: string; words: Word[] };

export function levenshtein(a: string, b: string): number {
  const A = [...a], B = [...b];
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[B.length];
}

/** Ignore whitespace, line breaks and width differences when comparing sign text. */
export const normText = (s: string) => s.normalize("NFKC").replace(/\s+/g, "");

/** Character error rate: edits / reference length. 0 is perfect; can exceed 1. */
export function cer(ref: string, hyp: string): number {
  const r = normText(ref), h = normText(hyp);
  if (!r.length) return h.length ? 1 : 0;
  return levenshtein(r, h) / [...r].length;
}

/** Readings compare in hiragana, so ラーメン and らーめん match. */
export const toHiragana = (s: string) =>
  s.normalize("NFKC").replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/\s+/g, "");

export function iou(a: Box, b: Box): number {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

export type WordMatch = { label: Word; pred: Word; iou: number; textExact: boolean; readingExact: boolean };

/**
 * Match predicted words to labeled ones. A pair matches when the text is the
 * same (after normalising) and the boxes overlap at all; pairs are taken in
 * order of IoU so each word is used once.
 */
export function matchWords(labels: Word[], preds: Word[]): { matches: WordMatch[]; missed: Word[]; extra: Word[] } {
  const pairs: { i: number; j: number; iou: number }[] = [];
  labels.forEach((l, i) =>
    preds.forEach((p, j) => {
      if (normText(l.text) !== normText(p.text)) return;
      const v = iou(l.bbox, p.bbox);
      if (v > 0) pairs.push({ i, j, iou: v });
    }),
  );
  pairs.sort((a, b) => b.iou - a.iou);
  const usedL = new Set<number>(), usedP = new Set<number>();
  const matches: WordMatch[] = [];
  for (const { i, j, iou: v } of pairs) {
    if (usedL.has(i) || usedP.has(j)) continue;
    usedL.add(i);
    usedP.add(j);
    matches.push({
      label: labels[i],
      pred: preds[j],
      iou: v,
      textExact: true,
      readingExact: toHiragana(labels[i].reading) === toHiragana(preds[j].reading),
    });
  }
  return {
    matches,
    missed: labels.filter((_, i) => !usedL.has(i)),
    extra: preds.filter((_, j) => !usedP.has(j)),
  };
}

export type PhotoScore = {
  id: string;
  cer: number;
  categoryOk: boolean;
  wordRecall: number;
  wordPrecision: number;
  meanIou: number;
  boxHitRate: number; // matched words with IoU >= 0.5
  readingAccuracy: number; // of matched words
  missed: string[];
  extra: string[];
  wrongReadings: { text: string; expected: string; got: string }[];
};

export const IOU_HIT = 0.5;

export function scorePhoto(label: Label, pred: Prediction): PhotoScore {
  const { matches, missed, extra } = matchWords(label.words, pred.words);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  return {
    id: label.id,
    cer: cer(label.full_text, pred.full_text),
    categoryOk: label.category === pred.category,
    wordRecall: label.words.length ? matches.length / label.words.length : 1,
    wordPrecision: pred.words.length ? matches.length / pred.words.length : 1,
    meanIou: mean(matches.map((m) => m.iou)),
    boxHitRate: matches.length ? matches.filter((m) => m.iou >= IOU_HIT).length / matches.length : 0,
    readingAccuracy: matches.length ? matches.filter((m) => m.readingExact).length / matches.length : 0,
    missed: missed.map((w) => w.text),
    extra: extra.map((w) => w.text),
    wrongReadings: matches.filter((m) => !m.readingExact).map((m) => ({ text: m.label.text, expected: m.label.reading, got: m.pred.reading })),
  };
}

export type EvalSummary = {
  photos: number;
  meanCer: number;
  categoryAccuracy: number;
  wordRecall: number;
  wordPrecision: number;
  meanIou: number;
  boxHitRate: number;
  readingAccuracy: number;
};

/** Word-level metrics are pooled over all words, not averaged per photo, so busy signs count more. */
export function summarizeEval(labels: Label[], preds: Prediction[]): { summary: EvalSummary; perPhoto: PhotoScore[] } {
  const perPhoto = labels.map((l, i) => scorePhoto(l, preds[i]));
  let nLabel = 0, nPred = 0, nMatch = 0, iouSum = 0, hits = 0, readOk = 0;
  labels.forEach((l, i) => {
    const { matches } = matchWords(l.words, preds[i].words);
    nLabel += l.words.length;
    nPred += preds[i].words.length;
    nMatch += matches.length;
    for (const m of matches) {
      iouSum += m.iou;
      if (m.iou >= IOU_HIT) hits++;
      if (m.readingExact) readOk++;
    }
  });
  const div = (a: number, b: number) => (b ? a / b : 0);
  return {
    perPhoto,
    summary: {
      photos: labels.length,
      meanCer: div(perPhoto.reduce((a, p) => a + p.cer, 0), perPhoto.length),
      categoryAccuracy: div(perPhoto.filter((p) => p.categoryOk).length, perPhoto.length),
      wordRecall: div(nMatch, nLabel),
      wordPrecision: div(nMatch, nPred),
      meanIou: div(iouSum, nMatch),
      boxHitRate: div(hits, nMatch),
      readingAccuracy: div(readOk, nMatch),
    },
  };
}
