import { expect, type Page } from "@playwright/test";
import type { Prefs } from "../../../lib/lingua/watch/memory";
import { test as signedIn } from "./auth";
import { fakeMicrophone, fakeYouTube } from "./fake-youtube";

export const VIDEO = "aaaaaaaaaaa";
export const TITLE = "公園をお散歩";

const LINES: [seconds: number, text: string][] = [
  [1, "今日は公園に来ました"],
  [4, "この公園はとても広いです"],
  [8, "犬と散歩している人が多いですね"],
  [12, "神社の前で写真を撮りました"],
  [16, "冷たい水がおいしいです"],
  [20, "また次の動画で"],
];
/** What copying YouTube's "Show transcript" panel gives. */
export const TRANSCRIPT = LINES.map(([s, text]) => `0:${String(s).padStart(2, "0")}\n${text}`).join("\n");

interface Stage {
  __player: { time(): number; touch(): void; o: { events: { onError(e: { data: number }): void } } };
  __say(text: string, options?: { interim?: boolean }): void;
  __micError(error: string): void;
}

export const say = (page: Page, text: string) => page.evaluate((t) => (window as unknown as Stage).__say(t), text);
/** The browser won't let us listen. Waits for the microphone it refuses. */
export async function blockMic(page: Page) {
  await page.getByRole("button", { name: "Stop listening" }).waitFor();
  await page.evaluate(() => (window as unknown as Stage).__micError("not-allowed"));
}
/** YouTube refuses to play the video, with one of its own codes. */
export async function refuse(page: Page, code: number) {
  await page.waitForFunction(() => "__player" in window);
  await page.evaluate((data) => (window as unknown as Stage).__player.o.events.onError({ data }), code);
}
export const filmTime = (page: Page) => page.evaluate(() => (window as unknown as Stage).__player.time());

/** Expects the film to stand still for longer than an answer stays up. */
export async function holdsStill(page: Page) {
  const at = await filmTime(page);
  await page.waitForTimeout(1800);
  expect(await filmTime(page)).toBe(at);
}
/** What was said, as the server counts it: a batch that arrives twice counts once. */
export const wordsSaid = (saves: Saved[]) =>
  [...new Map(saves.flatMap((s) => s.batches ?? []).map((b) => [b.id, b])).values()].flatMap((b) => b.moments).filter((m) => m.event === "said");

/** The learner goes to another tab or app, or comes back. */
export const switchApps = (page: Page, to: "hidden" | "visible") =>
  page.evaluate((state) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  }, to);

/**
 * The line the film stopped at, once its blank is listening. The film stops as
 * a line ends, and where frames are slow it runs a little into the next one.
 */
export async function lineAtBlank(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Stop listening" }).waitFor();
  const at = (await filmTime(page)) - 0.5;
  return LINES.filter(([s]) => s <= at).at(-1)![1];
}

/** How the learner likes to watch, chosen on an earlier visit. */
export const withPrefs = (page: Page, prefs: Partial<Prefs>) =>
  page.addInitScript(
    (stored) => {
      const key = "lingua:watch-prefs:00000000";
      if (!localStorage.getItem(key)) localStorage.setItem(key, stored);
    },
    JSON.stringify({ coached: ["mic-check"], ...prefs }),
  );

/** From a video's page to its first line, with the learner's own transcript. */
export async function startFilm(page: Page, transcript = TRANSCRIPT) {
  await page.goto(`/dashboard/watch/${VIDEO}`);
  await page.getByLabel("Transcript").fill(transcript);
  await page.getByRole("button", { name: "Use these words" }).click();
  await page.getByRole("button", { name: "Start the film" }).click();
}

export async function finishHere(page: Page) {
  await page.getByRole("button", { name: "How you watch" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Finish here" }).click();
}

export interface Saved {
  batches?: { id: string; moments: { base: string; event: string }[] }[];
  finished?: boolean;
  script?: unknown[];
}

/**
 * Signed in, with a stand-in for YouTube and a microphone to talk into.
 * Splitting lines into words runs for real; saving and looking videos up don't,
 * since there is no database and no YouTube here.
 */
export const test = signedIn.extend<{ saves: Saved[] }>({
  saves: async ({}, run) => run([]),
  page: async ({ page, saves }, run) => {
    await fakeYouTube(page);
    await fakeMicrophone(page);
    await page.route("https://i.ytimg.com/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"/>' }));
    await page.route("**/api/phrases/sync", (r) => r.abort());
    await page.route("**/api/watch", (r) =>
      r.fulfill({ json: r.request().method() === "POST" ? { id: VIDEO, startMs: 0, title: TITLE, channel: "さんぽ日和" } : { videos: [], canListen: false } }),
    );
    await page.route(/\/api\/watch\/(?!lines)[\w-]+$/, (r) => {
      if (r.request().method() !== "PUT") return r.fulfill({ json: { video: null, words: [], canListen: false, knows: 0 } });
      saves.push(r.request().postDataJSON());
      return r.fulfill({ json: { saved: true, xp: 3 } });
    });
    await run(page);
  },
});
export { expect };
