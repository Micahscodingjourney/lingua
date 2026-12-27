import type { Page } from "@playwright/test";

/**
 * Stands in for YouTube's player, which tests can't reach and shouldn't. Same
 * interface and the same habits: it answers by event, reports its time only a
 * few times a second, and the element it is given turns into an iframe.
 */
const PLAYER = /* js */ `
(() => {
  const DURATION = 95;
  class Player {
    constructor(el, options) {
      this.o = options;
      this.frame = document.createElement("iframe");
      this.frame.srcdoc = window.__videoPicture || "<body style='margin:0;height:100vh;background:linear-gradient(#7fb0c9,#cfe0d2 55%,#6f9a63 56%,#4f7d4a)'></body>";
      this.frame.style.border = "0";
      el.replaceWith(this.frame);
      this.t = options.playerVars.start || 0;
      this.rate = 1;
      this.state = -1;
      this.reported = this.t;
      window.__player = this;
      setTimeout(() => options.events.onReady({ target: this }), 60);
      setInterval(() => (this.reported = this.time()), 250);
    }
    time() {
      const t = this.state === 1 ? this.t + ((performance.now() - this.since) / 1000) * this.rate : this.t;
      if (this.state === 1 && t >= DURATION) this.set(0, DURATION);
      return Math.min(t, DURATION);
    }
    set(state, t = this.time()) {
      this.t = t;
      this.since = performance.now();
      this.reported = t;
      if (state === this.state) return;
      this.state = state;
      setTimeout(() => this.o.events.onStateChange({ data: state }), 20);
    }
    playVideo() {
      if (window.__blockAutoplay && !this.touched) return void this.o.events.onAutoplayBlocked({});
      this.set(1);
    }
    /** What a tap on the video itself does. */
    touch() {
      this.touched = true;
      this.set(this.state === 1 ? 2 : 1);
    }
    pauseVideo() { this.set(2); }
    seekTo(s) { const was = this.state; this.t = s; this.since = performance.now(); setTimeout(() => (this.reported = this.time()), 80); if (was !== 1 && was !== 2) this.set(1); }
    cueVideoById(o) { this.t = o.startSeconds || 0; this.reported = this.t; }
    setPlaybackRate(r) { this.t = this.time(); this.since = performance.now(); this.rate = r; }
    getCurrentTime() { return this.reported; }
    getDuration() { return this.state === -1 ? 0 : DURATION; }
    getVideoData() { return window.__videoInfo || { title: "公園をお散歩 | A walk in the park", author: "さんぽ日和" }; }
    unloadModule() {}
    getIframe() { return this.frame; }
    destroy() { this.frame.remove(); }
  }
  window.YT = { Player };
  window.onYouTubeIframeAPIReady?.();
})();
`;

export async function fakeYouTube(page: Page, { blockAutoplay = false } = {}) {
  await page.route("https://www.youtube.com/iframe_api", (route) => route.fulfill({ contentType: "text/javascript", body: PLAYER }));
  if (blockAutoplay) await page.addInitScript(() => Object.assign(window, { __blockAutoplay: true }));
}

/**
 * A speech recogniser the test talks into: page.evaluate(() => window.__say("こうえん")).
 * Pass interim: true for a guess made while still talking.
 */
export async function fakeMicrophone(page: Page) {
  await page.addInitScript(() => {
    type Handler = ((e?: unknown) => void) | null;
    class FakeRecognition {
      onstart: Handler = null;
      onresult: Handler = null;
      onerror: Handler = null;
      onend: Handler = null;
      start() {
        Object.assign(window, { __mic: this });
        setTimeout(() => this.onstart?.(), 30);
      }
      stop() {
        setTimeout(() => this.onend?.(), 10);
      }
      abort() {
        this.stop();
      }
    }
    Object.assign(window, {
      webkitSpeechRecognition: FakeRecognition,
      SpeechRecognition: FakeRecognition,
      __say(text: string, { interim = false } = {}) {
        const mic = (window as unknown as { __mic: FakeRecognition }).__mic;
        mic.onresult?.({ results: [[{ transcript: text }]] });
        if (!interim) mic.stop();
      },
      __micError(error: string) {
        const mic = (window as unknown as { __mic: FakeRecognition }).__mic;
        mic.onerror?.({ error });
        mic.onend?.();
      },
    });
  });
}
