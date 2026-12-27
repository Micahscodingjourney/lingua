/**
 * Write down what is said in a YouTube video, when the learner has no
 * transcript to paste.
 *
 * Google's Gemini API accepts a public YouTube link and listens to it on
 * Google's side, so Lingua never downloads the video or its captions. Long
 * clips lose words and their timing drifts, so a video is heard in short
 * stretches, a little ahead of where the learner is watching.
 *
 * Needs GEMINI_API_KEY. Without it, pasting a transcript still works.
 */
import * as z from "zod/v4";
import { shapeLines } from "@/lib/lingua/watch/transcript";
import type { RawLine } from "@/lib/lingua/watch/types";

export const LISTEN_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
/** Changing the prompt or the stretch length makes older results stale. */
export const LISTEN_VERSION = 1;
export const STRETCH_MS = 45_000;
/** Hear a little more than the stretch, so a sentence across the edge is caught whole. */
const BEFORE_MS = 1_500;
const AFTER_MS = 7_000;
/** Times are rounded and drift a little. */
const LOOSE_MS = 3_000;
const TIMEOUT_MS = 55_000;

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";

export type ListenProblem = "not-set-up" | "busy" | "unavailable" | "failed";
export class ListenError extends Error {
  constructor(
    public problem: ListenProblem,
    detail?: string,
    /** Gemini may have listened, so this may be on the bill although nothing came of it. */
    public paid = false,
  ) {
    super(detail ?? problem);
  }
}

export const canListen = () => !!process.env.GEMINI_API_KEY;

const PROMPT = `Write down every sentence spoken in Japanese in this clip, exactly as it is said.
- One entry per sentence or natural phrase, at most about 30 characters. Start a new entry when another person speaks.
- start and end are seconds from the beginning of this clip, with one decimal. start is when the first sound of the entry is heard, end is when the last sound stops.
- Use normal Japanese spelling with kanji, and 、。？！ where a subtitle would have them. Do not translate, correct or summarise. Leave out fillers like えーと only when they stand alone.
- Speech only. Leave out singing and song lyrics, sound effects, and text that is shown but not spoken. Leave out speech in other languages.
- If nobody speaks Japanese in the clip, return an empty list.`;

const SCHEMA = {
  type: "object",
  properties: {
    lines: {
      type: "array",
      items: {
        type: "object",
        properties: { start: { type: "number" }, end: { type: "number" }, text: { type: "string" } },
        required: ["start", "end", "text"],
      },
    },
  },
  required: ["lines"],
};

const Heard = z.object({ lines: z.array(z.object({ start: z.number(), end: z.number(), text: z.string() })) });
const Reply = z.object({
  status: z.string().optional(),
  steps: z.array(z.object({ type: z.string(), content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional() })).default([]),
});

/** Turn the model's answer into lines on the video's own clock, keeping those that start in this stretch. */
export function placeLines(heard: { start: number; end: number; text: string }[], stretch: number): RawLine[] {
  const from = stretch * STRETCH_MS;
  const clipStart = Math.max(0, from - BEFORE_MS);
  const clipMs = from + STRETCH_MS + AFTER_MS - clipStart;
  const cues = heard.map((l) => ({ start: Math.round(l.start * 1000), end: Math.round(l.end * 1000), text: l.text }));
  // We ask for times from the start of the clip. Some answers count from the start of the video instead.
  const fitting = (start: number) => cues.filter((c) => c.start >= start - LOOSE_MS && c.start <= start + clipMs + LOOSE_MS).length;
  const [fromClip, fromVideo] = [fitting(0), fitting(clipStart)];
  // Better to ask again than to show words at the wrong moment, or to remember this stretch as silent.
  if (Math.max(fromClip, fromVideo) * 2 < cues.length) throw new ListenError("failed", `gemini: times outside the clip (stretch ${stretch}, ${cues[0].start} ms)`, true);
  const offset = fromClip >= fromVideo ? clipStart : 0;
  return shapeLines(cues.map((c) => ({ ...c, start: c.start + offset, end: c.end + offset }))).filter((l) => l.start >= from && l.start < from + STRETCH_MS);
}

/** Hear one stretch of a video. An empty list means nobody speaks in it. */
export async function listenToStretch(videoId: string, stretch: number, apiKey = process.env.GEMINI_API_KEY, fetchImpl: typeof fetch = fetch): Promise<RawLine[]> {
  if (!apiKey) throw new ListenError("not-set-up");
  const from = stretch * STRETCH_MS;
  const seconds = (ms: number) => `${Math.max(0, ms) / 1000}s`;
  let res: Response;
  try {
    res = await fetchImpl(ENDPOINT, {
      method: "POST",
      // Key in a header, not the URL, so it stays out of request logs.
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        model: LISTEN_MODEL,
        input: [
          {
            type: "video",
            uri: `https://www.youtube.com/watch?v=${videoId}`,
            // We need the sound, not the picture.
            resolution: "low",
            processing: { type: "static", start_offset: seconds(from - BEFORE_MS), end_offset: seconds(from + STRETCH_MS + AFTER_MS) },
          },
          { type: "text", text: PROMPT },
        ],
        response_format: { type: "text", mime_type: "application/json", schema: SCHEMA },
        generation_config: { thinking_level: "low" },
        store: false,
      }),
    });
  } catch (e) {
    throw new ListenError("failed", e instanceof Error ? e.message : String(e), true);
  }
  if (!res.ok) {
    const detail = `gemini: HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 300)}`;
    if (res.status === 429 || res.status === 503) throw new ListenError("busy", detail);
    // Private, deleted, members-only and age-restricted videos can't be heard.
    if (res.status === 403 || res.status === 404 || (res.status === 400 && /video|uri|youtube/i.test(detail))) throw new ListenError("unavailable", detail);
    throw new ListenError("failed", detail);
  }
  const reply = Reply.safeParse(await res.json().catch(() => null));
  const text = reply.success ? reply.data.steps.filter((s) => s.type === "model_output").flatMap((s) => s.content ?? []).map((c) => c.text ?? "").join("") : "";
  let heard: z.infer<typeof Heard>;
  try {
    heard = Heard.parse(JSON.parse(text));
  } catch {
    throw new ListenError("failed", `gemini: unreadable answer (${reply.success ? reply.data.status : "no reply"})`, true);
  }
  return heard.lines.length ? placeLines(heard.lines, stretch) : [];
}
