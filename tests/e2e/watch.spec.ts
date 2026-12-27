import type { Route } from "@playwright/test";
import { blockMic, expect, filmTime, finishHere, holdsStill, lineAtBlank, refuse, say, startFilm, switchApps, test, TITLE, TRANSCRIPT, VIDEO, withPrefs, wordsSaid } from "./support/watch";

test("brings a video, and says the word the film waits for", async ({ page, saves }) => {
  await page.goto("/dashboard/immerse");
  await page.getByRole("link", { name: /Watch in Japanese/ }).click();
  await page.getByLabel("Bring any Japanese video from YouTube").fill(`https://youtu.be/${VIDEO}?si=x`);
  await expect(page.getByText(TITLE)).toBeVisible();
  await page.getByRole("link", { name: "Take my seat" }).click();

  // Nobody can listen to the video here, so the learner brings its words.
  await page.getByLabel("Transcript").fill(TRANSCRIPT);
  await expect(page.getByText("6 lines, up to 0:24. Looks good.")).toBeVisible();
  await page.getByRole("button", { name: "Use these words" }).click();
  await page.getByRole("radio", { name: "Speak up" }).click();
  await page.getByRole("button", { name: "Start the film" }).click();

  // The first time, the microphone is tried out before the lights go down.
  await page.getByRole("button", { name: "Speak" }).click();
  await page.getByRole("button", { name: "Stop listening" }).waitFor();
  await say(page, "こんばんは");
  await expect(page.getByText("They're glad you came.")).toBeVisible();

  const line = await lineAtBlank(page);
  const stoppedAt = await filmTime(page);
  await page.waitForTimeout(400);
  expect(await filmTime(page)).toBe(stoppedAt);
  await say(page, line);
  await expect(page.getByText("よし！")).toBeVisible();
  await expect.poll(() => filmTime(page)).toBeGreaterThan(stoppedAt);

  await finishHere(page);
  await expect(page.getByRole("heading", { name: "You said 1 word." })).toBeVisible();
  await expect.poll(() => wordsSaid(saves)).toHaveLength(1);
});

test("shows what it heard, and lets the learner pick the word instead", async ({ page }) => {
  await withPrefs(page, { pace: "speak" });
  await startFilm(page);
  const line = await lineAtBlank(page);
  await say(page, "ありがとう");
  await expect(page.getByText(/I heard 「ありがとう」/)).toBeVisible();

  await page.getByRole("button", { name: "Stop listening" }).waitFor();
  await page.getByRole("button", { name: "Pick it instead" }).click();
  expect(await page.evaluate(() => (window as unknown as { __mic: { open: boolean } }).__mic.open)).toBe(false);
  const choices = page.getByRole("group", { name: "Which word was it?" }).getByRole("button");
  await expect(choices).toHaveCount(4);
  // Readings sit above the kanji, so leave them out to compare with the line.
  const words = await choices.evaluateAll((all) => all.map((b) => [...b.querySelectorAll("rt")].reduce((t, rt) => t.replace(rt.textContent!, ""), b.textContent!)));
  const right = words.findIndex((w) => line.includes(w));
  await choices.nth((right + 1) % 4).click();
  await expect(choices.nth((right + 1) % 4)).toBeDisabled();
  await choices.nth(right).click();
  await expect(page.getByText("よし！")).toBeVisible();

  await finishHere(page);
  await expect(page.getByRole("heading", { name: "You caught 1 word." })).toBeVisible();
});

test("waits while the learner reads a word's meaning, or looks at another app", async ({ page }) => {
  await withPrefs(page, { pace: "speak" });
  await startFilm(page);
  const line = page.getByTestId("line");
  await say(page, await lineAtBlank(page));
  await expect(page.getByText("よし！")).toBeVisible();
  // The film would go on in a moment, but not behind a panel.
  await line.getByRole("button").first().click();
  await holdsStill(page);
  const stoppedAt = await filmTime(page);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect.poll(() => filmTime(page)).toBeGreaterThan(stoppedAt);

  await lineAtBlank(page);
  await switchApps(page, "hidden");
  await expect(page.getByRole("button", { name: "Speak", exact: true })).toBeVisible();
  await switchApps(page, "visible");
  await page.getByRole("button", { name: "Stop listening" }).waitFor();
});

test("keeps a word as a phrase card that leads back to its moment", async ({ page }) => {
  await withPrefs(page, { pace: "watch" });
  await startFilm(page);
  await page.getByTestId("line").getByRole("button").first().click();
  await page.getByRole("button", { name: "Keep as a card" }).click();
  await expect(page.getByRole("button", { name: "In your cards" })).toBeVisible();

  await page.goto("/dashboard/phrases/mine");
  const cards = page.getByRole("main").or(page.locator("body")).getByRole("button", { name: /: / });
  await cards.first().click();
  await expect(page.getByRole("link", { name: `Hear it again in “${TITLE}”` })).toHaveAttribute("href", new RegExp(`/dashboard/watch/${VIDEO}\\?t=\\d+$`));
});

test("fixes a line that was written down wrong, for good", async ({ page, saves }) => {
  await withPrefs(page, { pace: "watch" });
  await startFilm(page);
  const line = page.getByTestId("line");
  await line.getByRole("button").first().click();
  await page.getByRole("button", { name: "Wrong word? Fix the line" }).click();
  await page.getByLabel("What they really say").fill("明日も公園に来ます");
  await page.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => saves.some((s) => JSON.stringify(s.script ?? "").includes("明日も公園に来ます"))).toBe(true);

  await page.reload();
  await page.getByRole("button", { name: "Start the film" }).click();
  await expect(line).toContainText("明日");
});

test("plays one of Lingua's own scenes, voices and all", async ({ page }) => {
  await withPrefs(page, { quiet: true, pace: "speak" });
  await page.goto("/dashboard/watch");
  await page.getByRole("link", { name: /park/ }).click();
  await page.getByRole("button", { name: "Start the film" }).click();
  // The film's clock is the recording itself, so a blank only comes if the voices play.
  await expect(page.getByRole("group", { name: "Which word was it?" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Show me" }).click();
  await finishHere(page);
  await expect(page.getByText("Voices: VOICEVOX Nemo")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Next:/ })).toBeVisible();
});

test("shows a long line whole on the shortest phones", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 553 });
  await withPrefs(page, { pace: "watch" });
  await startFilm(page, "0:01\n昨日は友達と一緒に駅前の新しい喫茶店で温かいコーヒーを飲みながらたくさん話しました\n0:12\nまた次の動画で");
  const line = page.getByTestId("line");
  await expect(line).toContainText("しました");
  const hidden = () => line.evaluate((el) => { const room = el.closest("[data-tight]")!; return room.scrollHeight - room.clientHeight; });
  await expect.poll(hidden).toBe(0);
  // Turned on its side, there is more room and the letters may grow again.
  const small = (await line.boundingBox())!.height;
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(hidden).toBe(0);
  await expect.poll(async () => (await line.boundingBox())!.height).not.toBe(small);
});

test("shows everything in a laptop's low window", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 625 });
  await withPrefs(page, { pace: "speak" });
  await page.goto(`/dashboard/watch/${VIDEO}`);
  await page.getByLabel("Transcript").fill(TRANSCRIPT);
  const whole = { ratio: 0.98 };
  await expect(page.getByRole("button", { name: "Use these words" })).toBeInViewport(whole);
  await page.getByRole("button", { name: "Use these words" }).click();
  await expect(page.getByRole("button", { name: "Start the film" })).toBeInViewport(whole);
  await page.getByRole("button", { name: "Start the film" }).click();

  await page.getByRole("button", { name: "Stop listening" }).waitFor();
  const script = page.getByRole("complementary", { name: "Script so far" });
  // From 800 pixels on, there is room for the script beside the film as well.
  for (const height of [625, 799, 800]) {
    await page.setViewportSize({ width: 1366, height });
    await expect(page.getByTestId("line")).toBeInViewport(whole);
    await expect(page.getByRole("button", { name: "Skip" })).toBeInViewport(whole);
    await expect(script).toBeVisible({ visible: height >= 800 });
  }
});

test("brings the button into view once the words are in", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 553 });
  await page.goto(`/dashboard/watch/${VIDEO}`);
  await page.getByLabel("Transcript").fill(TRANSCRIPT);
  await expect(page.getByRole("button", { name: "Use these words" })).toBeInViewport({ ratio: 0.98 });
});

test("asks for one more tap when the browser holds the sound back", async ({ page }) => {
  await withPrefs(page, { pace: "watch" });
  await page.addInitScript(() => {
    const { play } = HTMLMediaElement.prototype;
    let refusals = 2;
    HTMLMediaElement.prototype.play = function () {
      return refusals-- > 0 ? Promise.reject(new DOMException("Not now", "NotAllowedError")) : play.call(this);
    };
  });
  await page.goto("/dashboard/watch/park");
  await page.getByRole("button", { name: "Start the film" }).click();
  await page.getByRole("button", { name: "Play the film" }).click();
  await expect(page.getByTestId("line")).toBeVisible();
});

test("works from the keyboard", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones have none");
  await withPrefs(page, { pace: "speak" });
  await startFilm(page);
  await expect.poll(() => filmTime(page)).toBeGreaterThan(1.2);
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await page.keyboard.press("Space");

  await lineAtBlank(page);
  const heardTo = await filmTime(page);
  await page.keyboard.press("h");
  await page.keyboard.press("r");
  await expect(page.getByText("Listen for it…")).toBeVisible();
  await page.getByRole("button", { name: "Stop listening" }).waitFor();
  await page.keyboard.press("s");
  await expect.poll(() => filmTime(page)).toBeGreaterThan(heardTo);
});

test("writes the subtitles by listening, once the learner says they are an adult", async ({ page }) => {
  await withPrefs(page, { pace: "watch" });
  await page.route(`**/api/watch/${VIDEO}`, (r) => (r.request().method() === "GET" ? r.fulfill({ json: { video: null, words: [], canListen: true, knows: 0 } }) : r.fallback()));
  const heard: number[] = [];
  await page.route(`**/api/watch/${VIDEO}/listen`, (r) => {
    const { stretch } = r.request().postDataJSON();
    heard.push(stretch);
    const words = [{ text: "今日", reading: "きょう", base: "今日", meaning: "today" }, { text: "は" }, { text: "公園", reading: "こうえん", base: "公園", meaning: "park" }, { text: "です" }];
    return r.fulfill({ json: { lines: stretch ? [] : [{ start: 1000, end: 3500, words }] } });
  });
  await page.goto(`/dashboard/watch/${VIDEO}`);
  const yes = page.getByRole("button", { name: "I'm 18 or older" });
  await yes.waitFor();
  expect(heard).toEqual([]);
  await yes.click();
  await page.getByRole("button", { name: "Start the film" }).click();
  await expect(page.getByTestId("line")).toContainText("公園");
  // Asked once, not at every film.
  await page.reload();
  await expect(page.getByRole("button", { name: "Start the film" })).toBeEnabled();
});

test("gets going again after a lost connection", async ({ page }) => {
  await page.route(`**/api/watch/${VIDEO}`, (r) => r.abort(), { times: 1 });
  await page.goto(`/dashboard/watch/${VIDEO}`);
  await expect(page.getByText("You seem to be offline.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByLabel("Transcript")).toBeVisible();
});

test("tells the server later what was said without a connection", async ({ page, saves }) => {
  await withPrefs(page, { pace: "speak" });
  await startFilm(page);
  const noSaving = (r: Route) => (r.request().method() === "PUT" ? r.abort() : r.fallback());
  await page.route(`**/api/watch/${VIDEO}`, noSaving);
  await say(page, await lineAtBlank(page));
  await expect(page.getByText("よし！")).toBeVisible();
  await finishHere(page);
  await expect(page.getByRole("heading", { name: "You said 1 word." })).toBeVisible();
  expect(wordsSaid(saves)).toEqual([]);

  await page.unroute(`**/api/watch/${VIDEO}`, noSaving);
  await page.goto("/dashboard/watch");
  await expect.poll(() => wordsSaid(saves)).toHaveLength(1);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your films", exact: true })).toBeVisible();
  expect(wordsSaid(saves)).toHaveLength(1);
});

test("says when the microphone is blocked, and goes on with picking", async ({ page }) => {
  await withPrefs(page, { pace: "speak" });
  await startFilm(page);
  // Some browsers only want a tap first, so one refusal isn't the end of it.
  await blockMic(page);
  await page.getByRole("button", { name: "Speak", exact: true }).click();
  await blockMic(page);
  await expect(page.getByText("The microphone is blocked, so pick it instead.")).toBeVisible();
  await expect(page.getByRole("group", { name: "Which word was it?" }).getByRole("button")).toHaveCount(4);
});

test("says so when YouTube won't play a video here", async ({ page }) => {
  await page.goto(`/dashboard/watch/${VIDEO}`);
  await page.getByLabel("Transcript").waitFor();
  await refuse(page, 150);
  await expect(page.getByText("YouTube won't play this video here.")).toBeVisible();
  await page.getByRole("link", { name: "Pick another film" }).click();
  await expect(page.getByRole("heading", { name: "What are we watching?" })).toBeVisible();
});

test("takes a video from the phone's share menu", async ({ page }) => {
  await page.goto(`/dashboard/watch?title=${encodeURIComponent(TITLE)}&text=${encodeURIComponent(`${TITLE} https://youtu.be/${VIDEO}?si=x&t=75`)}`);
  await expect(page.getByRole("link", { name: "Take my seat" })).toHaveAttribute("href", /aaaaaaaaaaa/);
  await expect(page.getByLabel("Bring any Japanese video from YouTube")).toHaveValue(`https://www.youtube.com/watch?v=${VIDEO}&t=75s`);
});
