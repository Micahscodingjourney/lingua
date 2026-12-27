/**
 * Listen for one spoken phrase in Japanese, using the browser's own speech
 * recognition (Chrome, Edge, Safari, and the iOS app).
 *
 * Browsers disagree about when a phrase is over: Safari may never mark a
 * result final. So a short silence after the last word ends the turn here,
 * and whatever was heard by then is the answer.
 *
 * iPhones need more care. On iOS 27, cutting a turn short leaves the next
 * ones deaf for a minute or two, with no error to show for it
 * (https://bugs.webkit.org/show_bug.cgi?id=321436). Two things help: never
 * stopping a turn ourselves, and letting the phone say something right before
 * each one. So there we answer as soon as we have enough, let the turn run out
 * by itself, and open every turn with a spoken 「はい、どうぞ」 (go ahead).
 */

export type ListenError = "unsupported" | "denied" | "no-speech" | "network" | "aborted";
export type ListenResult = { ok: true; alternatives: string[] } | { ok: false; error: ListenError };

export interface ListenOptions {
  /** What we hope to hear. Chrome can lean toward it, which helps with homophones. */
  expect?: string | string[];
  /** The microphone is live: tell the learner to speak. */
  onStart?: () => void;
  /** Best guesses so far, while the learner is still talking. */
  onInterim?: (alternatives: string[]) => void;
  /** That's enough: answer now instead of waiting for silence. */
  until?: (alternatives: string[]) => boolean;
  /** End the turn this long after the last new word. */
  quietMs?: number;
  /** Give up after this long, whatever happens. */
  maxMs?: number;
}

export interface Listening {
  result: Promise<ListenResult>;
  /** Resolves once the browser has let go of the microphone, so audio or video can play again. */
  released: Promise<void>;
  /** Finish now and use what was heard so far. */
  stop: () => void;
  /** Cancel. `result` settles straight away as "aborted". */
  abort: () => void;
  /** The answer no longer matters: free the microphone as fast as this phone can take. Use it when another turn may follow. */
  letGo: () => void;
}

/* The parts of the Web Speech API we use. TypeScript's DOM types don't include it. */
interface Alternative {
  transcript: string;
}
interface ResultEvent {
  results: ArrayLike<ArrayLike<Alternative>>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  phrases?: unknown;
  onstart: (() => void) | null;
  onresult: ((e: ResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
interface SpeechGlobals {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
  SpeechRecognitionPhrase?: new (phrase: string, boost?: number) => unknown;
}

const globals = (): SpeechGlobals => globalThis as unknown as SpeechGlobals;

export function isSpeechSupported(): boolean {
  const g = globals();
  return !!(g.SpeechRecognition ?? g.webkitSpeechRecognition);
}

const ERRORS: Record<string, ListenError> = {
  "not-allowed": "denied",
  "service-not-allowed": "denied",
  "audio-capture": "unsupported",
  "language-not-supported": "unsupported",
  "no-speech": "no-speech",
  network: "network",
  aborted: "aborted",
};

/** iPhones and iPads from iOS 26.6, the first version anyone saw it on. The app's own web view doesn't say which it is, so assume the worst there. */
function isFragile(): boolean {
  if (typeof navigator === "undefined") return false;
  const { userAgent, platform, maxTouchPoints } = navigator;
  // iPads call themselves Macs, but no Mac has a touch screen.
  const apple = /iP(hone|ad|od)/.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);
  const [major, minor] = (/Version\/(\d+)\.(\d+)/.exec(userAgent)?.slice(1) ?? [27, 0]).map(Number);
  return apple && (major > 26 || (major === 26 && minor >= 6));
}

const CUE = "はい、どうぞ";
const CUE_GAP_MS = 350;

/** Have the phone say "go ahead". Resolves when it's time to listen, whatever happens. */
function sayCue(): { over: Promise<void>; cancel: () => void } {
  if (typeof speechSynthesis === "undefined" || typeof SpeechSynthesisUtterance === "undefined") return { over: Promise.resolve(), cancel: () => {} };
  let timer: ReturnType<typeof setTimeout>;
  const over = new Promise<void>((resolve) => {
    const end = () => {
      clearTimeout(timer);
      timer = setTimeout(resolve, CUE_GAP_MS);
    };
    timer = setTimeout(end, 3000);
    const u = new SpeechSynthesisUtterance(CUE);
    u.lang = "ja-JP";
    u.onend = end;
    u.onerror = end;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  });
  return { over, cancel: () => speechSynthesis.cancel() };
}

/** Some models refuse hints. Once one does, stop offering them for this visit. */
let hintsRefused = false;
let current: Listening | null = null;

/** Results arrive in segments, each with ranked guesses. Join them, varying the last segment. */
function collect(e: ResultEvent): string[] {
  const segments = Array.from(e.results);
  if (!segments.length) return [];
  const lead = segments.slice(0, -1).map((s) => s[0]?.transcript ?? "").join("");
  const guesses = Array.from(segments[segments.length - 1], (a) => (lead + a.transcript).trim());
  return [...new Set(guesses.filter(Boolean))];
}

export function listenJapanese({ expect, onStart, onInterim, until, quietMs = 1300, maxMs = 12_000 }: ListenOptions = {}): Listening {
  const fragile = isFragile();
  const before = current;
  if (fragile) before?.stop();
  else before?.abort();

  const g = globals();
  const Ctor = g.SpeechRecognition ?? g.webkitSpeechRecognition;
  let settle!: (r: ListenResult) => void;
  let release!: () => void;
  const result = new Promise<ListenResult>((r) => (settle = r));
  const released = new Promise<void>((r) => (release = r));

  if (!Ctor) {
    settle({ ok: false, error: "unsupported" });
    release();
    return { result, released, stop: () => {}, abort: () => {}, letGo: () => {} };
  }

  let rec: Recognition | undefined;
  let cue: ReturnType<typeof sayCue> | undefined;
  let heard: string[] = [];
  let failure: ListenError | null = null;
  /** Answered. */
  let done = false;
  /** The browser has finished with this turn. */
  let ended = false;
  let retrying = false;
  let quiet: ReturnType<typeof setTimeout> | undefined;

  const finish = (r: ListenResult) => {
    if (done) return;
    done = true;
    clearTimeout(quiet);
    clearTimeout(limit);
    settle(r);
  };
  const outcome = (): ListenResult => (heard.length ? { ok: true, alternatives: heard } : { ok: false, error: failure ?? "no-speech" });
  const drop = () => {
    try {
      rec?.abort();
    } catch {
      // Already over.
    }
  };
  const stop = () => {
    if (fragile) {
      finish(outcome());
      // It ends by itself soon after the learner stops talking. If it never does, let go.
      setTimeout(() => {
        if (!ended) drop();
        release();
      }, 4000);
      return;
    }
    try {
      rec!.stop();
      // Safari can go quiet without an end event. Don't leave the learner waiting for it.
      setTimeout(() => {
        if (!done) {
          finish(outcome());
          drop();
          release();
        }
      }, 1500);
    } catch {
      finish(outcome());
      release();
    }
  };
  const limit = setTimeout(stop, maxMs + (fragile ? 3000 : 0));

  const start = () => {
    if (done) return release();
    rec = new Ctor();
    rec.lang = "ja-JP";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 5;

    const hints = (Array.isArray(expect) ? expect : [expect]).filter((s): s is string => !!s);
    if (hints.length && !hintsRefused && g.SpeechRecognitionPhrase && "phrases" in rec) {
      try {
        rec.phrases = hints.map((h) => new g.SpeechRecognitionPhrase!(h, 3));
      } catch {
        hintsRefused = true;
      }
    }

    rec.onstart = () => {
      if (!done) onStart?.();
    };
    rec.onresult = (e) => {
      if (done) return;
      const next = collect(e);
      if (!next.length) return;
      heard = next;
      onInterim?.(next);
      clearTimeout(quiet);
      if (until?.(next)) return stop();
      quiet = setTimeout(stop, quietMs);
    };
    rec.onerror = (e) => {
      if (e.error === "phrases-not-supported" && !hintsRefused) {
        hintsRefused = true;
        retrying = true;
        return;
      }
      failure = ERRORS[e.error] ?? "network";
    };
    rec.onend = () => {
      if (retrying && !done) {
        retrying = false;
        return start();
      }
      ended = true;
      finish(outcome());
      release();
    };

    try {
      rec.start();
    } catch {
      failure = "denied";
      finish(outcome());
      release();
    }
  };

  const listening: Listening = {
    result,
    released,
    stop,
    abort: () => {
      finish({ ok: false, error: "aborted" });
      cue?.cancel();
      drop();
      // Safari sometimes skips the end event after an abort.
      setTimeout(release, 600);
    },
    letGo: () => {
      if (!fragile) return listening.abort();
      // Still saying "go ahead": then the turn never has to open.
      if (!rec) cue?.cancel();
      stop();
    },
  };
  current = listening;
  void released.then(() => {
    if (current === listening) current = null;
  });
  if (!fragile) start();
  else {
    // Let the last turn run out before opening another, but don't wait forever.
    const clear = Promise.race([before?.released, new Promise((r) => setTimeout(r, before ? 2500 : 0))]);
    void clear.then(() => {
      if (done) return release();
      cue = sayCue();
      return cue.over.then(start);
    });
  }
  return listening;
}
