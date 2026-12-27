"use client";

import { useId, useState } from "react";
import { parseTranscript, type ParsedTranscript, type TranscriptProblem } from "@/lib/lingua/watch/transcript";
import type { RawLine } from "@/lib/lingua/watch/types";
import { videoUrl } from "@/lib/lingua/watch/youtube";
import { NightButton } from "./parts";

const PROBLEM: Record<TranscriptProblem, string> = {
  empty: "There are no lines in there yet.",
  "no-times": "I can't find the times. Copy the transcript with its timestamps showing.",
  "not-japanese": "This isn't Japanese. In the transcript panel, choose Japanese at the bottom.",
  "too-long": "That's longer than Lingua can take. Try a shorter video.",
};

const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/** Bring your own words: YouTube's transcript panel, or a subtitle file. */
export function ScriptPaste({ videoId, intro, onScript, onBack, onRetry }: { videoId: string; intro?: string; onScript: (lines: RawLine[]) => void; onBack?: () => void; onRetry?: () => void }) {
  const [text, setText] = useState("");
  const box = useId();
  const result: ParsedTranscript | null = text.trim() ? parseTranscript(text) : null;

  return (
    <div>
      <h2 className="font-display text-2xl">Bring the words</h2>
      <p className="mt-1 text-[15px] leading-relaxed text-[#a9bab0]">{intro ?? "This video needs its transcript. Copying it takes about ten seconds on a computer, and then it's saved for your phone too."}</p>

      <ol className="mt-4 space-y-2 text-[15px] leading-snug">
        {[
          <>
            Open{" "}
            <a href={videoUrl(videoId)} target="_blank" rel="noopener noreferrer" className="font-semibold text-forest-300 underline underline-offset-4">
              the video on YouTube
            </a>
          </>,
          <>
            Under it, tap <b>…more</b>, then <b>Show transcript</b>
          </>,
          <>Select all the lines, copy, and paste them here</>,
        ].map((step, i) => (
          <li key={i} className="flex gap-3">
            <span lang="ja" className="font-jp grid h-6 w-6 shrink-0 place-items-center rounded-full border border-kin-light/70 text-[13px] text-kin-light" aria-hidden="true">
              {"一二三"[i]}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>

      <label htmlFor={box} className="sr-only">
        Transcript
      </label>
      <textarea
        id={box}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          const file = e.dataTransfer.files[0];
          if (!file) return;
          e.preventDefault();
          void file.text().then(setText);
        }}
        rows={5}
        lang="ja"
        spellCheck={false}
        placeholder={"0:03\n今日は公園に行きます\n0:06\n…"}
        className="font-jp mt-4 w-full resize-none rounded-2xl border border-night-3 bg-[#fbf8f0] p-4 text-[15px] leading-relaxed text-ink placeholder:text-ink/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300"
      />
      <div className="mt-2 flex min-h-6 items-center justify-between gap-3 text-sm">
        <p role="status" className={result && !result.ok ? "text-[#f0a48f]" : "text-forest-300"}>
          {result && (result.ok ? `${result.lines.length} lines, up to ${clock(result.lines[result.lines.length - 1].end)}. Looks good.` : PROBLEM[result.problem])}
        </p>
        <label className="shrink-0 cursor-pointer text-[#a9bab0] underline-offset-4 hover:text-paper hover:underline">
          Use a file
          <input
            type="file"
            accept=".srt,.vtt,.txt,text/plain"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void file.text().then(setText);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <NightButton className="mt-3 w-full" disabled={!result?.ok} onClick={() => result?.ok && onScript(result.lines)}>
        Use these words
      </NightButton>
      {(onBack || onRetry) && (
        <button type="button" onClick={onBack ?? onRetry} className="mt-1 w-full py-2.5 text-sm text-[#a9bab0] underline-offset-4 hover:text-paper hover:underline">
          {onBack ? "Never mind" : "Try again without it"}
        </button>
      )}
    </div>
  );
}
