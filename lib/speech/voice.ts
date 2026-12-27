/**
 * Say something in Japanese: a recording when we have one, otherwise the
 * device's own Japanese voice.
 *
 * One shared <audio> element plays every recording. iPhones only let an
 * element play on its own after a tap has started it once, so reusing it
 * means the next card can speak without another tap. It also keeps playing
 * with the ringer switched off, which Web Audio doesn't.
 */

export type PlaybackEnd = "ended" | "stopped" | "failed";

export interface PlayOptions {
  text: string;
  /** Recording to play. Leave out to use the device's voice. */
  src?: string;
  /** 1 is normal, 0.7 is slow. Pitch stays the same. */
  rate?: number;
  /** Seconds into the recording, about 60 times a second while it plays. Recordings only. */
  onTime?: (seconds: number) => void;
}

export interface Playback {
  done: Promise<PlaybackEnd>;
  stop: () => void;
}

let element: HTMLAudioElement | null = null;
let current: Playback | null = null;

const audioElement = () => (element ??= new Audio());

/** Voices we'd rather hear, best first. Names differ by platform. */
const PREFERRED = [/enhanced|premium|natural/i, /nanami|keita/i, /google/i, /kyoko|o-?ren|hattori/i];

function japaneseVoice(): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith("ja"));
  for (const p of PREFERRED) {
    const hit = voices.find((v) => p.test(v.name));
    if (hit) return hit;
  }
  return voices[0];
}

/** Chrome loads its voice list late. Wait for it once, but never for long. */
function voicesReady(): Promise<void> {
  if (speechSynthesis.getVoices().length) return Promise.resolve();
  return new Promise((resolve) => {
    const ready = () => resolve();
    speechSynthesis.addEventListener("voiceschanged", ready, { once: true });
    setTimeout(ready, 800);
  });
}

export function stopVoice() {
  current?.stop();
}

const SILENCE = "data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YRAAAAAAAAAAAAAAAAAAAAAAAAAA";
let unlocked = false;

/** Call while handling a tap, so that later the voice can start without one. Plays a blink of silence. */
export function unlockVoice() {
  if (unlocked || current) return;
  unlocked = true;
  const el = audioElement();
  el.src = SILENCE;
  el.play().catch(() => (unlocked = false));
}

export function playJapanese({ text, src, rate = 1, onTime }: PlayOptions): Playback {
  stopVoice();
  let settle!: (end: PlaybackEnd) => void;
  let over = false;
  let cleanup = () => {};
  const done = new Promise<PlaybackEnd>((r) => (settle = r));
  const finish = (end: PlaybackEnd) => {
    if (over) return;
    over = true;
    cleanup();
    if (current === playback) current = null;
    settle(end);
  };
  const playback: Playback = { done, stop: () => finish("stopped") };
  current = playback;

  const speak = async () => {
    if (typeof speechSynthesis === "undefined") return finish("failed");
    await voicesReady();
    if (over) return;
    const voice = japaneseVoice();
    if (!voice) return finish("failed");
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ja-JP";
    u.voice = voice;
    u.rate = rate;
    u.onend = () => finish("ended");
    u.onerror = () => finish("failed");
    cleanup = () => speechSynthesis.cancel();
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  };

  if (!src) {
    void speak();
    return playback;
  }

  const el = audioElement();
  let frame = 0;
  const tick = () => {
    onTime?.(el.currentTime);
    frame = requestAnimationFrame(tick);
  };
  cleanup = () => {
    cancelAnimationFrame(frame);
    el.onended = el.onerror = null;
    el.pause();
  };
  el.onended = () => finish("ended");
  // A missing or blocked file falls back to the device's voice.
  const fallback = () => {
    if (over) return;
    cleanup();
    void speak();
  };
  el.onerror = fallback;
  el.src = src;
  el.preservesPitch = true;
  el.defaultPlaybackRate = rate;
  el.playbackRate = rate;
  el.play().then(
    () => {
      if (!over && onTime) frame = requestAnimationFrame(tick);
    },
    (e: unknown) => {
      // The browser wants a tap first: say so rather than switching voices.
      if ((e as { name?: string })?.name === "NotAllowedError") finish("failed");
      else fallback();
    },
  );
  return playback;
}
