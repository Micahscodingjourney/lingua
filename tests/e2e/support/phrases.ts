import type { Page } from "@playwright/test";
import { getPhrase, type Phrase } from "../../../lib/phrases";
import { test as signedIn } from "./auth";

/** Heard and read by the stand-ins below. */
interface Fakes {
  /** What the learner will say next. Empty means silence. */
  __say: string;
  /** Recordings played so far, oldest first. */
  __played: string[];
}

/** A voice that says everything in a third of a second, and a microphone that hears `__say`. */
function fakeSound() {
  const w = window as unknown as Fakes & Record<string, unknown>;
  w.__say = "";
  w.__played = [];
  const timers = new WeakMap<HTMLMediaElement, ReturnType<typeof setTimeout>>();
  HTMLMediaElement.prototype.play = function () {
    if (!this.src.startsWith("data:")) w.__played.push(this.src);
    clearTimeout(timers.get(this));
    timers.set(this, setTimeout(() => this.dispatchEvent(new Event("ended")), 330));
    return Promise.resolve();
  };
  HTMLMediaElement.prototype.pause = function () {
    clearTimeout(timers.get(this));
  };

  class Microphone {
    onstart?: () => void;
    onresult?: (e: { results: { transcript: string }[][] }) => void;
    onerror?: (e: { error: string }) => void;
    onend?: () => void;
    private over = false;
    start() {
      setTimeout(() => this.onstart?.(), 20);
      setTimeout(() => {
        if (this.over) return;
        if (w.__say) this.onresult?.({ results: [[{ transcript: w.__say }]] });
        else this.onerror?.({ error: "no-speech" });
        if (!w.__say) this.stop();
      }, 120);
    }
    stop() {
      if (this.over) return;
      this.over = true;
      setTimeout(() => this.onend?.(), 0);
    }
    abort() {
      this.stop();
    }
  }
  w.SpeechRecognition = w.webkitSpeechRecognition = Microphone;
}

export const say = (page: Page, text: string) => page.evaluate((t) => void ((window as unknown as Fakes).__say = t), text);

const played = (page: Page) => page.evaluate(() => (window as unknown as Fakes).__played);

/** Follows the reader: each call waits for the next recording and says which phrase it was. */
export async function follow(page: Page): Promise<() => Promise<Phrase>> {
  let heard = (await played(page)).length;
  return async () => {
    await page.waitForFunction((n) => (window as unknown as Fakes).__played.length > n, heard);
    const all = await played(page);
    heard = all.length;
    return getPhrase(/\/([\w-]+)\.\w\.mp3$/.exec(all[all.length - 1])![1])!;
  };
}

/** Start with these phrases already met. Listening and speaking are due as told. */
export async function withPhrases(page: Page, ids: string[], due: { hear?: boolean; say?: boolean } = {}) {
  const now = Date.now();
  const DAY = 86_400_000;
  const card = (isDue?: boolean) => ({ due: isDue ? now - DAY : now + 5 * DAY, stability: 6, difficulty: 5, scheduledDays: 6, learningSteps: 0, reps: 3, lapses: 0, state: 2, lastReview: now - 6 * DAY });
  const cards = Object.fromEntries(ids.map((id) => [id, { hear: card(due.hear), say: card(due.say) }]));
  await page.addInitScript((stored) => {
    const key = "lingua:phrases:00000000";
    if (!localStorage.getItem(key)) localStorage.setItem(key, stored);
  }, JSON.stringify({ cards }));
}

/** Signed in, with a fake voice and microphone, and no server to sync with. */
export const test = signedIn.extend({
  page: async ({ page }, run) => {
    await page.addInitScript(fakeSound);
    await page.route("**/api/phrases/sync", (r) => r.abort());
    await run(page);
  },
});
export { expect } from "@playwright/test";
