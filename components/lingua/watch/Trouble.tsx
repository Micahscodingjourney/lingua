import type { ReactNode } from "react";
import { PLAYER_PROBLEM, troubleText, wayOut } from "@/lib/lingua/watch/words";
import { NightButton, NightLink } from "./parts";

/** Something went wrong. Says what it is, and puts what helps first. */
function Trouble({ text, className = "", children }: { text: string; className?: string; children: ReactNode }) {
  return (
    <div role="alert" className={`flex flex-col items-center justify-center gap-5 text-center ${className}`}>
      <p className="max-w-sm text-[17px] leading-snug text-balance">{text}</p>
      <div className="flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}

/** No more subtitles are coming. */
export function ScriptTrouble({ code, onRetry, onPaste, className }: { code: string; onRetry: () => void; onPaste: () => void; className?: string }) {
  const way = wayOut(code);
  return (
    <Trouble text={troubleText(code)} className={className}>
      {way === "sign-in" && <NightLink href="/login">Sign in</NightLink>}
      {way === "retry" && <NightButton onClick={onRetry}>Try again</NightButton>}
      {way !== "sign-in" && (
        <NightButton quiet={way === "retry"} onClick={onPaste}>
          Paste a transcript
        </NightButton>
      )}
    </Trouble>
  );
}

/** The player can't show the video. */
export function PlayerTrouble({ problem, className }: { problem: keyof typeof PLAYER_PROBLEM; className?: string }) {
  // Another film would run into the same ad blocker.
  const same = problem === "blocked";
  return (
    <Trouble text={PLAYER_PROBLEM[problem]} className={className}>
      {same && <NightButton onClick={() => window.location.reload()}>Try again</NightButton>}
      <NightLink href="/dashboard/watch" quiet={same}>
        Pick another film
      </NightLink>
    </Trouble>
  );
}
