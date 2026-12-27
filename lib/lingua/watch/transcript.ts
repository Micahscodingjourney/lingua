/**
 * Turn whatever the learner pasted into timed lines: YouTube's "Show
 * transcript" panel, or an .srt / .vtt subtitle file. Pure text in, lines
 * out, so it runs in the browser (instant feedback) and again on the server.
 */
import type { RawLine } from "./types";

export type TranscriptFormat = "youtube" | "srt" | "vtt";
export type TranscriptProblem = "empty" | "no-times" | "not-japanese" | "too-long";
export type ParsedTranscript =
  | { ok: true; format: TranscriptFormat; lines: RawLine[] }
  | { ok: false; problem: TranscriptProblem };

export const MAX_TRANSCRIPT_CHARS = 400_000;
export const MAX_TRANSCRIPT_LINES = 4000;

/** A line with no known end (the last one) stays up this long. */
const LAST_LINE_MS = 4000;
/** Never hold a line on screen longer than this when the next one is far away. A paragraph gets this for each line in it. */
const MAX_LINE_MS = 12_000;
/** Longer lines are split so there is one thing to listen for at a time. */
const MAX_LINE_CHARS = 34;
/** Auto-captions break mid-phrase; crumbs shorter than this join the next line. */
const MIN_LINE_CHARS = 6;
const MIN_LINE_MS = 1200;

// ---------- times ----------

const CUE = /^\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})/;
const STAMP = /^\s*((?:\d{1,2}:)?\d{1,2}:\d{2})(?![\d.,]*\s*-->)\s*(.*)$/;

export function clockToMs(t: string): number {
  const [head, frac = ""] = t.trim().split(/[.,]/);
  const seconds = head.split(":").reduce((acc, p) => acc * 60 + Number(p), 0);
  return seconds * 1000 + (frac ? Number(frac.padEnd(3, "0").slice(0, 3)) : 0);
}

/** YouTube hides "1 minute, 5 seconds" (or 1 分 5 秒) next to 1:05 for screen readers, and it comes along when copied. */
function spokenLabelMs(s: string): number | null {
  const m = /^(?:(\d+)\s*(?:hours?|時間),?\s*)?(?:(\d+)\s*(?:minutes?|分),?\s*)?(?:(\d+)\s*(?:seconds?|秒))?$/i.exec(s.trim());
  if (!m || !(m[1] || m[2] || m[3])) return null;
  return ((Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0)) * 1000;
}

// ---------- text ----------

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " " };
const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー]/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Strip markup, sound notes and speaker names: only words that are spoken should stay. */
export function cleanCaption(s: string): string {
  return s
    .replace(/<[^>]*>/g, "")
    .replace(/\{\\[^}]*\}/g, "")
    .replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp);/g, (e) => ENTITIES[e])
    .replace(/[\uFF61-\uFF9F]+/g, (half) => half.normalize("NFKC"))
    .replace(/[[［【〔][^\]］】〕]{0,24}[\]］】〕]/g, "") // [音楽] 【拍手】
    .replace(/^\s*(?:>>+|[-–—－])\s*/, "")
    .replace(/^\s*[（(][^）)]{1,12}[）)]/, "") // (田中) in front of a line names the speaker
    .replace(/[（(][^）)]*(?:音楽|拍手|笑|歓声|音|声|BGM)[）)]/g, "")
    .replace(/[♪♫♬]+/g, "")
    .replace(/[\s\u3000]+/g, "\u3000")
    .replace(/^[\u3000～〜]+|\u3000+$/g, "")
    // An ideographic space marks a pause in Japanese; between Latin words use a normal one.
    .replace(/([A-Za-z0-9,.!?'])\u3000(?=[A-Za-z0-9])/g, "$1 ");
}

/** Share of a text's letters that are Japanese; 0 when there is no kana at all (Chinese, English). */
export function japaneseShare(text: string): number {
  let ja = 0;
  let all = 0;
  let kana = 0;
  for (const c of text) {
    if (!/\p{L}/u.test(c)) continue;
    all++;
    if (JAPANESE.test(c)) ja++;
    if (KANA.test(c)) kana++;
  }
  return all && kana ? ja / all : 0;
}

// ---------- formats ----------

interface Cue {
  start: number;
  end: number | null;
  text: string[];
}

/** .srt and .vtt: "start --> end", then text up to a blank line. */
function parseCues(rows: string[]): Cue[] {
  const cues: Cue[] = [];
  let open: Cue | null = null;
  for (const row of rows) {
    const m = CUE.exec(row);
    if (m) {
      // Without blank lines between cues, the next cue's number ends up in this one.
      if (open && open.text.length > 1 && /^\d+$/.test(open.text[open.text.length - 1])) open.text.pop();
      open = { start: clockToMs(m[1]), end: clockToMs(m[2]), text: [] };
      cues.push(open);
    } else if (!row.trim()) {
      // YouTube's own .vtt puts a line with a single space inside a cue.
      if (open && row === "") open = null;
    } else open?.text.push(row.trim());
  }
  return cues;
}

/** Auto-caption .vtt files repeat the previous line above each new one. Keep each line once. */
function unroll(cues: Cue[]): Cue[] {
  const out: Cue[] = [];
  let last = "";
  for (const c of cues) {
    const fresh = c.text.map((t) => t.replace(/<[^>]*>/g, "").trim()).filter((t) => t && t !== last);
    if (!fresh.length) {
      if (out.length && c.end) out[out.length - 1].end = c.end;
      continue;
    }
    last = fresh[fresh.length - 1];
    out.push({ ...c, text: fresh });
  }
  return out;
}

const PANEL_FOOTER = /^(?:Japanese|日本語|English|英語)(?:\s*[（(][^）)]*[）)])?$/i;
const CHAPTER = /^(?:Chapter|チャプター)\s*\d+/i;

/** YouTube's transcript panel: a time, then the words said from that moment. */
function parsePanel(rows: string[]): Cue[] {
  const stamps = rows.map((r) => STAMP.exec(r));
  const labelled = (m: RegExpExecArray) => !m[2] || spokenLabelMs(m[2]) === clockToMs(m[1]);
  const alone = stamps.filter((m) => m && labelled(m)).length;
  const inline = stamps.filter((m) => m && !labelled(m)).length;
  // Times normally sit on their own row. Then "10:30に集合" inside a sentence is speech, not a time.
  const ownRow = alone > 0 && alone >= inline;

  const cues: Cue[] = [];
  rows.forEach((row, i) => {
    const m = stamps[i];
    const open = cues[cues.length - 1];
    if (m && (ownRow ? labelled(m) : clockToMs(m[1]) >= (open?.start ?? 0))) {
      cues.push({ start: clockToMs(m[1]), end: null, text: m[2] && !labelled(m) ? [m[2]] : [] });
      return;
    }
    const text = row.trim();
    if (!open || !text || PANEL_FOOTER.test(text) || CHAPTER.test(text)) return;
    if (!open.text.length && spokenLabelMs(text) === open.start) return;
    open.text.push(text);
  });
  // A chapter title sits between two segments and reads like an extra row of the first one.
  for (const c of cues) if (c.text.length > 1 && JAPANESE.test(c.text[0]) && !JAPANESE.test(c.text[c.text.length - 1])) c.text.pop();
  return cues;
}

// ---------- shaping ----------

const SENTENCE_END = /[。！？!?…]$/;

interface TimedText {
  start: number;
  end: number | null;
  text: string;
}

/** YouTube's panel counts in whole seconds, so two lines can claim the same moment. They become one. */
function joinSameStart(cues: TimedText[], glue: string): TimedText[] {
  const out: TimedText[] = [];
  for (const cue of cues) {
    const prev = out[out.length - 1];
    if (prev?.start !== cue.start) out.push(cue);
    else {
      const text = prev.text === cue.text ? prev.text : prev.text + glue + cue.text;
      out[out.length - 1] = { start: prev.start, end: prev.end === null || cue.end === null ? (prev.end ?? cue.end) : Math.max(prev.end, cue.end), text };
    }
  }
  return out;
}

/** Join crumbs, so every line is worth pausing after. */
function joinCrumbs(lines: RawLine[], glue: string): RawLine[] {
  const out: RawLine[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    const crumb = prev && !SENTENCE_END.test(prev.text) && (prev.text.length < MIN_LINE_CHARS || prev.end - prev.start < MIN_LINE_MS);
    if (crumb && line.start - prev.end < 300 && prev.text.length + line.text.length <= MAX_LINE_CHARS - 6) {
      out[out.length - 1] = { start: prev.start, end: line.end, text: prev.text + glue + line.text };
    } else out.push(line);
  }
  return out;
}

/** Where a new word most likely starts, the best guess first: after a space or a particle, then wherever kana meets kanji. */
const WORD_STARTS = [/(?<=\s)(?=\S)|(?<=[はがをにでともてへねよ])(?=[一-龠々ァ-ヶ])/g, /(?<=[ぁ-ん])(?<![おごっ])(?=[一-龠々ァ-ヶ])/g];

/** Automatic captions have no pauses to split at. Cut them into about equal parts, at a word if one starts nearby. */
function cutEvenly(text: string): string[] {
  const count = Math.ceil(text.length / MAX_LINE_CHARS);
  const starts = WORD_STARTS.map((re) => [...text.matchAll(re)].map((m) => m.index));
  const cuts = Array.from({ length: count - 1 }, (_, i) => {
    const even = Math.round((text.length * (i + 1)) / count);
    const nearest = (at: number[]) => at.filter((s) => Math.abs(s - even) <= MAX_LINE_CHARS / 4).sort((a, b) => Math.abs(a - even) - Math.abs(b - even))[0];
    const near = nearest(starts[0]) ?? nearest(starts[1]);
    // Never between the two halves of a rare kanji or an emoji.
    return near ?? (/[\uDC00-\uDFFF]/.test(text[even]) ? even + 1 : even);
  });
  return [0, ...cuts].map((from, i) => text.slice(from, cuts[i]));
}

/** Split a long line at sentence ends, then at pauses, sharing out its time by length. */
function splitLong(line: RawLine): RawLine[] {
  if (line.text.length <= MAX_LINE_CHARS) return [line];
  const pieces = (re: RegExp) => line.text.split(re).filter((p) => p.trim());
  let parts = pieces(/(?<=[。！？!?])/);
  if (parts.some((p) => p.length > MAX_LINE_CHARS)) parts = pieces(/(?<=[。！？!?、\u3000])/);
  const phrases: string[] = [];
  for (const p of parts) {
    const last = phrases[phrases.length - 1];
    if (last && !/[。！？!?]$/.test(last) && last.length + p.length <= MAX_LINE_CHARS) phrases[phrases.length - 1] = last + p;
    else phrases.push(p);
  }
  // A phrase that is only a little too long stays whole. One that runs on and on can't.
  const chunks = phrases.flatMap((p) => (p.length > MAX_LINE_CHARS * 2 ? cutEvenly(p) : [p]));
  if (chunks.length < 2) return [line];
  const total = chunks.reduce((n, c) => n + c.length, 0);
  let at = line.start;
  return chunks.map((text, i) => {
    const start = at;
    at = i === chunks.length - 1 ? line.end : Math.round(at + ((line.end - line.start) * text.length) / total);
    return { start, end: at, text: text.replace(/^\u3000+|\u3000+$/g, "") };
  });
}

/** A line is known by the moment it starts, so no two may share one. */
function apart(lines: RawLine[]): RawLine[] {
  let last = -1;
  return lines.map((l) => {
    last = Math.max(l.start, last + 1);
    return { ...l, start: last, end: Math.max(l.end, last + 1) };
  });
}

/** Clean, order and shape timed lines from any source (pasted, a file, or transcribed audio). */
export function shapeLines(cues: TimedText[]): RawLine[] {
  const spoken = cues
    .map((c) => ({ ...c, text: cleanCaption(c.text) }))
    .filter((c) => c.text && Number.isFinite(c.start) && c.start >= 0 && /[\p{L}\p{N}]/u.test(c.text))
    .sort((a, b) => a.start - b.start);
  // Auto-captions have no punctuation at all: their crumbs are one flowing phrase.
  const glue = spoken.some((l) => /[。、！？]/.test(l.text)) ? "\u3000" : "";
  const sorted = joinSameStart(spoken, glue);
  const timed: RawLine[] = sorted.map((c, i) => {
    const next = sorted[i + 1]?.start ?? Infinity;
    const end = c.end !== null && c.end > c.start ? c.end : next === Infinity ? c.start + LAST_LINE_MS : next;
    return { start: c.start, end: Math.min(end, next, c.start + MAX_LINE_MS * Math.ceil(c.text.length / MAX_LINE_CHARS)), text: c.text };
  });
  return apart(joinCrumbs(timed, glue).flatMap(splitLong));
}

export function parseTranscript(input: string): ParsedTranscript {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!text.trim()) return { ok: false, problem: "empty" };
  if (text.length > MAX_TRANSCRIPT_CHARS) return { ok: false, problem: "too-long" };
  const rows = text.split("\n");

  const isCues = rows.some((r) => CUE.test(r));
  let cues = isCues ? parseCues(rows) : parsePanel(rows);
  if (isCues && /<\d{2}:\d{2}:\d{2}\.\d{3}><c>/.test(text)) cues = unroll(cues);
  if (!cues.length) return { ok: false, problem: "no-times" };

  const lines = shapeLines(cues.map((c) => ({ start: c.start, end: c.end, text: c.text.join("\u3000") })));
  if (!lines.length) return { ok: false, problem: "empty" };
  if (lines.length > MAX_TRANSCRIPT_LINES) return { ok: false, problem: "too-long" };
  if (japaneseShare(lines.map((l) => l.text).join("")) < 0.5) return { ok: false, problem: "not-japanese" };
  return { ok: true, format: isCues ? (/^\s*WEBVTT/.test(text) ? "vtt" : "srt") : "youtube", lines };
}
