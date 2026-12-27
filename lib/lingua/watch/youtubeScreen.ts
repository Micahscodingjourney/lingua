/**
 * Plays a YouTube video through YouTube's own embedded player and lets the
 * theater drive it. Nothing is drawn over the player and nothing is hidden
 * from it, which YouTube asks of sites that embed videos.
 */
import type { PlayerInfo, PlayerScreen } from "./show";
import type { ScreenEvent } from "./theater";

/* The parts of the YouTube IFrame Player API we use. */
interface Player {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  cueVideoById(options: { videoId: string; startSeconds?: number }): void;
  setPlaybackRate(rate: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  getVideoData?(): { title?: string; author?: string };
  unloadModule?(name: string): void;
  getIframe(): HTMLIFrameElement;
  destroy(): void;
}
interface PlayerOptions {
  videoId: string;
  width: string;
  height: string;
  playerVars: Record<string, string | number>;
  events: Record<string, (e: { data?: unknown }) => void>;
}
interface YouTubeApi {
  Player: new (el: HTMLElement, options: PlayerOptions) => Player;
}
interface YouTubeGlobals {
  YT?: Partial<YouTubeApi>;
  onYouTubeIframeAPIReady?: () => void;
}

const API_URL = "https://www.youtube.com/iframe_api";
const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;

let api: Promise<YouTubeApi> | null = null;
function loadApi(): Promise<YouTubeApi> {
  return (api ??= new Promise((resolve, reject) => {
    const g = window as unknown as YouTubeGlobals;
    if (g.YT?.Player) return resolve(g.YT as YouTubeApi);
    const before = g.onYouTubeIframeAPIReady;
    g.onYouTubeIframeAPIReady = () => {
      before?.();
      resolve(g.YT as YouTubeApi);
    };
    const script = document.createElement("script");
    script.src = API_URL;
    script.onerror = () => {
      // Try again next time instead of remembering the failure.
      api = null;
      script.remove();
      reject(new Error("youtube_api_blocked"));
    };
    document.head.append(script);
  }));
}

/** https://developers.google.com/youtube/iframe_api_reference#onError */
const PROBLEM: Record<number, PlayerInfo["problem"]> = { 2: "not-found", 100: "not-found", 101: "embedding-off", 150: "embedding-off" };

/** The player reports its place a few times a second. Between reports we count on, but never far. */
const MAX_GUESS_MS = 400;
/** Our guess may run ahead by this much. Then stand still until the player catches up. */
const MAX_BACKSTEP_MS = 600;
/** After a jump the player goes on reporting the old place for a moment. */
const SEEK_SETTLE_MS = 5000;

export class YouTubeScreen implements PlayerScreen {
  private player: Player | null = null;
  private listeners = new Set<(e: ScreenEvent) => void>();
  private infoListeners = new Set<() => void>();
  private state: PlayerInfo = { ready: false, title: "", channel: "", durationMs: null, needsTap: false, problem: null };
  private gone = false;
  private playing = false;
  private started = false;
  private wantsToPlay = false;
  private rate = 1;

  private reported = -1;
  private reportedAt = 0;
  private shown = 0;
  /** Where we just jumped to, and what the player said before the jump. */
  private jump: { to: number; from: number; at: number } | null = null;

  constructor(
    box: HTMLElement,
    private videoId: string,
    private startMs = 0,
    private clock: () => number = () => performance.now(),
  ) {
    this.shown = startMs;
    // The API swaps this element for its iframe, so it can't be one React owns.
    const seat = document.createElement("div");
    box.append(seat);
    loadApi().then(
      ({ Player }) => {
        if (this.gone) return seat.remove();
        const player = new Player(seat, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: {
            playsinline: 1,
            rel: 0,
            // Lingua shows the words, one step at a time. The player's own captions would give them away.
            cc_load_policy: 0,
            iv_load_policy: 3,
            // Full screen would leave the subtitles and the microphone behind.
            fs: 0,
            origin: window.location.origin,
            ...(startMs >= 1000 ? { start: Math.floor(startMs / 1000) } : {}),
          },
          events: {
            onReady: () => {
              this.player = player;
              const iframe = player.getIframe();
              iframe.title = "YouTube video player";
              this.learn({ ready: true });
              this.learnVideo();
              if (this.startMs !== startMs) player.cueVideoById({ videoId, startSeconds: this.startMs / 1000 });
              if (this.wantsToPlay) player.playVideo();
            },
            onStateChange: (e) => this.onState(e.data as number),
            onError: (e) => this.learn({ problem: PROBLEM[e.data as number] ?? "failed" }),
            onAutoplayBlocked: () => this.learn({ needsTap: true }),
          },
        });
        this.dispose = () => {
          this.gone = true;
          this.listeners.clear();
          this.infoListeners.clear();
          player.destroy();
          box.replaceChildren();
        };
      },
      () => this.learn({ problem: "blocked" }),
    );
  }

  dispose = () => {
    this.gone = true;
  };

  private emit(e: ScreenEvent) {
    for (const l of [...this.listeners]) l(e);
  }
  private learn(patch: Partial<PlayerInfo>) {
    this.state = { ...this.state, ...patch };
    for (const l of [...this.infoListeners]) l();
  }

  /** Title and length. The player may know them right away, or only once the video starts. */
  private learnVideo() {
    if (!this.player) return;
    const { title, author } = this.player.getVideoData?.() ?? {};
    const next = { title: title || this.state.title, channel: author || this.state.channel, durationMs: Math.round(this.player.getDuration() * 1000) || this.state.durationMs };
    if (next.title !== this.state.title || next.channel !== this.state.channel || next.durationMs !== this.state.durationMs) this.learn(next);
  }

  private onState(state: number) {
    this.playing = state === PLAYING;
    this.reported = -1;
    this.learnVideo();
    if (state === PLAYING) {
      if (!this.started) {
        this.started = true;
        // Captions can be on by default in the viewer's own YouTube settings.
        this.player?.unloadModule?.("captions");
      }
      if (this.state.needsTap) this.learn({ needsTap: false });
      this.emit("playing");
    } else if (state === PAUSED) this.emit("paused");
    else if (state === ENDED) this.emit("ended");
  }

  info = () => this.state;
  onInfo = (listener: () => void) => {
    this.infoListeners.add(listener);
    return () => this.infoListeners.delete(listener);
  };
  on(listener: (e: ScreenEvent) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  play() {
    this.wantsToPlay = true;
    this.player?.playVideo();
  }
  pause() {
    this.wantsToPlay = false;
    this.player?.pauseVideo();
  }
  setRate(rate: number) {
    this.rate = rate;
    this.player?.setPlaybackRate(rate);
  }
  seek(ms: number) {
    if (!this.started) {
      // Seeking a video that hasn't started would start it.
      this.startMs = this.shown = ms;
      this.player?.cueVideoById({ videoId: this.videoId, startSeconds: ms / 1000 });
      return;
    }
    this.jump = { to: ms, from: this.player!.getCurrentTime() * 1000, at: this.clock() };
    this.shown = ms;
    this.reported = -1;
    this.player!.seekTo(ms / 1000, true);
  }

  now() {
    if (!this.player || !this.started) return this.shown;
    const at = this.clock();
    const real = this.player.getCurrentTime() * 1000;
    if (this.jump) {
      const { to, from, at: since } = this.jump;
      const stale = Math.abs(real - from) < Math.abs(real - to);
      if (stale && at - since < SEEK_SETTLE_MS) return this.shown;
      this.jump = null;
      this.shown = real;
    }
    if (real !== this.reported) {
      this.reported = real;
      this.reportedAt = at;
    }
    const guess = real + (this.playing ? Math.min(at - this.reportedAt, MAX_GUESS_MS) * this.rate : 0);
    const back = this.shown - guess;
    if (back > 0 && back < MAX_BACKSTEP_MS) return this.shown;
    return (this.shown = guess);
  }
}
