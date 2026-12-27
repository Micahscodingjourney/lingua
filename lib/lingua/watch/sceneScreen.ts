/**
 * Plays one of Lingua's own scenes. The sound is an audio file, and the paper
 * theatre draws itself from this screen's clock.
 */
import type { PlayerInfo, PlayerScreen } from "./show";
import type { ScreenEvent } from "./theater";

/** Some browsers report an audio file's place in steps. Between steps we count on, but not far. */
const MAX_GUESS_MS = 120;

export class SceneScreen implements PlayerScreen {
  private listeners = new Set<(e: ScreenEvent) => void>();
  private infoListeners = new Set<() => void>();
  private state: PlayerInfo;
  private wanted = false;
  private priming = false;
  private place = { at: -1, seen: 0 };

  constructor(
    src: string,
    about: Pick<PlayerInfo, "title" | "channel" | "durationMs">,
    private audio: HTMLAudioElement = new Audio(),
    private clock: () => number = () => performance.now(),
  ) {
    this.state = { ...about, ready: false, needsTap: false, problem: null };
    audio.preload = "auto";
    audio.addEventListener("loadedmetadata", () => this.learn({ ready: true }));
    audio.addEventListener("playing", () => {
      if (this.priming && !this.wanted) return;
      this.learn({ needsTap: false });
      this.emit("playing");
    });
    audio.addEventListener("pause", () => {
      if (!audio.ended && !this.priming) this.emit("paused");
    });
    audio.addEventListener("ended", () => this.emit("ended"));
    audio.addEventListener("error", () => this.learn({ problem: "failed" }));
    audio.src = src;
    audio.load();
  }

  private learn(patch: Partial<PlayerInfo>) {
    this.state = { ...this.state, ...patch };
    for (const l of [...this.infoListeners]) l();
  }
  private emit(e: ScreenEvent) {
    for (const l of [...this.listeners]) l(e);
  }

  info = () => this.state;
  onInfo(listener: () => void) {
    this.infoListeners.add(listener);
    return () => this.infoListeners.delete(listener);
  }
  on(listener: (e: ScreenEvent) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** iPhones only play sound that a tap asked for. Start and stop once inside the tap, and later plays are allowed. */
  prime() {
    this.priming = true;
    this.audio
      .play()
      .then(() => !this.wanted && this.audio.pause())
      .catch(() => {})
      // The pause event comes a moment after the call.
      .finally(() => setTimeout(() => (this.priming = false), 50));
  }

  play() {
    this.wanted = true;
    this.audio.play().catch((e: unknown) => {
      if ((e as Error)?.name === "NotAllowedError") this.learn({ needsTap: true });
    });
    // It may be running already, from priming.
    if (this.priming && !this.audio.paused) this.emit("playing");
  }
  pause() {
    this.wanted = false;
    this.audio.pause();
  }
  seek(ms: number) {
    this.audio.currentTime = ms / 1000;
    this.place = { at: ms, seen: this.clock() };
  }
  setRate(rate: number) {
    this.audio.playbackRate = rate;
    this.audio.preservesPitch = true;
  }

  /** Bound, because the picture asks for the time on every frame. */
  now = (): number => {
    const at = this.audio.currentTime * 1000;
    const seen = this.clock();
    if (at !== this.place.at) this.place = { at, seen };
    if (this.audio.paused) return at;
    return at + Math.min(seen - this.place.seen, MAX_GUESS_MS) * this.audio.playbackRate;
  };

  dispose() {
    this.listeners.clear();
    this.infoListeners.clear();
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
  }
}
