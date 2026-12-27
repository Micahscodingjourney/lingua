/** What the watching screens say about a film and about what can go wrong, in one place. */
import type { Fit } from "./fit";

export const PACES = [
  { value: "watch", label: "Just watch", body: "English sits on new words, then comes off. The video never stops." },
  { value: "join", label: "Join in", body: "English on new words, and every now and then the video waits for you to say one." },
  { value: "speak", label: "Speak up", body: "You fill in a word in almost every line. A workout for your mouth." },
] as const;

/** Beats a second. People chat at about seven, news readers a little under. */
export const isFast = ({ speed }: Fit) => speed > 8;
/** How hard a film is, in one line of its ticket. */
export function fitText(fit: Fit): string {
  // With little to go on, "5% of the words" says more about us than about the learner.
  const words = fit.known >= 0.2 ? `You know ${Math.round(fit.known * 20) * 5}% of it` : fit.everyday >= 0.7 ? "Everyday words" : fit.everyday >= 0.5 ? "Some rarer words" : "Many rare words";
  return `${words} · ${isFast(fit) ? "Fast talk" : fit.speed < 5.5 ? "Slow talk" : "Natural pace"}`;
}

/** By the server's error code. */
const TROUBLE: Record<string, string> = {
  listen_busy: "Too many people are asking Google to listen right now. Give it a minute.",
  listen_unavailable: "Lingua can't listen to this video. It may be private, live or brand new. You can paste its transcript instead.",
  listen_not_set_up: "Lingua can't listen to videos yet. Paste the transcript and it works right away.",
  listen_failed: "Lingua couldn't make out this part of the video.",
  daily_limit: "That's all the listening for today. Come back tomorrow, or paste a transcript.",
  offline: "You seem to be offline.",
  unauthorized: "You've been signed out. Sign in again to go on.",
  not_a_youtube_link: "That doesn't look like a YouTube link.",
  embedding_off: "The owner of this video only allows it on YouTube itself. Try another one.",
  video_not_found: "YouTube can't find this video. It may be private or deleted.",
};
export const troubleText = (code: string) => TROUBLE[code] ?? "Something went wrong. Try again in a moment.";

/** Lingua will not get further with these by itself, today or ever. The learner's own copy of the words will. */
const NEEDS_WORDS = ["listen_unavailable", "listen_not_set_up", "daily_limit"];
/** What gets the learner going again: another try, signing in, or bringing the words. */
export const wayOut = (code: string): "retry" | "sign-in" | "paste" => (code === "unauthorized" ? "sign-in" : NEEDS_WORDS.includes(code) ? "paste" : "retry");

/** Asked once. A transcript has no such rule. */
export const ADULTS_ONLY = "Google's Gemini listens to the video for us, a minute ahead of you. Google only allows that for adults.";

export const PLAYER_PROBLEM = {
  "not-found": TROUBLE.video_not_found,
  // The player gives this code for a video that has been taken down, too.
  "embedding-off": "YouTube won't play this video here. It may be gone, or its owner only allows it on YouTube itself. Try another one.",
  blocked: "YouTube's player couldn't load. An ad blocker or a strict network can stop it.",
  failed: "This video wouldn't play. Try another one.",
} as const;

/** We may not switch them off for the learner: YouTube's player has no documented call for it. */
export const NO_CAPTIONS = "Subtitles in the video itself? Turn them off with its CC button, or they'll give the answers away.";

export const CANNOT_LISTEN = {
  unsupported: "This browser can't listen to you, so you'll pick words instead. Chrome and Safari can.",
  denied: "The microphone is blocked for this site. Allow it in your browser's settings, or keep picking words.",
  network: "Your browser can't reach its speech service, so you'll pick words for now.",
  silent: "I couldn't hear you, so you'll pick words for now. Turn the microphone on to try again.",
} as const;

/** The same at the blank where it happened, with the words to pick from right below. */
export const SO_PICK = {
  unsupported: "This browser can't listen to you, so pick it instead.",
  denied: "The microphone is blocked, so pick it instead.",
  network: "Your browser can't reach its speech service, so pick it instead.",
  silent: "I can't hear you just now, so pick it instead.",
} as const;

/** A whole line longer than this is a mouthful. */
const MOUTHFUL = 14;
/**
 * How much to ask for at a blank. One short word on its own is the hardest
 * thing to recognise, so short words, and any word after a miss, come with
 * more of their line.
 */
export function askFor({ beats, lineBeats, tries }: { beats: number; lineBeats: number; tries: number }): "word" | "line" | "around" {
  if (beats > 2 && !tries) return "word";
  return lineBeats <= MOUTHFUL ? "line" : "around";
}

const CHEERS = ["いいね！", "よし！", "その調子！", "ばっちり！", "さすが！"];
export const cheerFor = (n: number) => CHEERS[n % CHEERS.length];
