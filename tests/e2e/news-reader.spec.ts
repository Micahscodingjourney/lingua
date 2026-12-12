import { expect, test } from "./support/auth";

// Lingua's own easy-Japanese news: the feed and the reader. The API routes are
// stubbed; coverage, tier picking and furigana rules have unit and DB tests.

const FEED = {
  items: [
    { article_id: "a1", slug: "sakura", topic: "weather", published_on: "2026-12-12", tier: "beginner", title: "さくら が さきました", coverage: 0.97, assisted: false },
    { article_id: "a2", slug: "train", topic: "life", published_on: "2026-12-11", tier: "beginner", title: "電車 が とまりました", coverage: 0.8, assisted: true },
  ],
};

const article = (tier: "beginner" | "intermediate") => ({
  id: "a2",
  slug: "train",
  topic: "life",
  publishedOn: "2026-12-11",
  sources: [{ outlet: "Example Rail", title: "Service notice", url: "https://example.com/notice" }],
  correction: tier === "beginner" ? "An earlier version gave the wrong line name." : null,
  tier,
  tiers: [
    { tier: "beginner", coverage: 0.8 },
    { tier: "intermediate", coverage: 0.6 },
  ],
  coverage: tier === "beginner" ? 0.8 : 0.6,
  assisted: true,
  title: { text: "電車がとまりました", furigana: "でんしゃがとまりました", known: false },
  tokens: [
    { text: "きょう", reading: "きょう", meaning: "today", known: true },
    { text: "、" , known: false },
    { text: "電車", furigana: "でんしゃ", reading: "でんしゃ", meaning: "train", known: false },
    { text: "が", known: false },
    { text: "とまりました。\n\n", reading: "とまりました", meaning: "stopped", known: true },
    { text: "あした", reading: "あした", meaning: "tomorrow", known: true },
    { text: "は うごきます。", known: false },
  ],
});

test.beforeEach(async ({ page }) => {
  await page.route("**/api/articles", (route) => route.fulfill({ json: FEED }));
  await page.route("**/api/articles/a2*", (route) => {
    const tier = new URL(route.request().url()).searchParams.get("tier") === "intermediate" ? "intermediate" : "beginner";
    return route.fulfill({ json: article(tier) });
  });
});

test("feed lists articles and opens the reader", async ({ page }) => {
  await page.goto("/dashboard/reading/news");
  await expect(page.getByText("さくら が さきました")).toBeVisible();
  await expect(page.getByText("You know 97%")).toBeVisible();
  await expect(page.getByText("With furigana")).toBeVisible();
  await page.getByText("電車 が とまりました").click();
  await expect(page).toHaveURL(/\/dashboard\/reading\/news\/a2$/);
});

test("reader shows furigana on unknown kanji, glosses, sources and corrections", async ({ page }, info) => {
  await page.goto("/dashboard/reading/news/a2");
  await expect(page.getByTestId("correction")).toContainText("wrong line name");
  await expect(page.getByTestId("coverage")).toContainText("You know 80%");
  await expect(page.getByTestId("coverage")).toContainText("Furigana is on");

  // Furigana only where the word has an unlearned kanji.
  const rts = page.locator("article p rt");
  await expect(rts).toHaveCount(1);
  await expect(rts.first()).toHaveText("でんしゃ");
  // Words the learner can read are marked; the blank line makes two paragraphs.
  await expect(page.locator("article [data-known=true]")).toHaveCount(3);
  await expect(page.locator("article p[lang=ja]")).toHaveCount(2);

  await page.getByRole("button", { name: /電車/ }).click();
  const gloss = page.getByRole("dialog", { name: "Word meaning" });
  await expect(gloss).toContainText("train");
  await page.screenshot({ path: info.outputPath("reader.png"), fullPage: true });

  await expect(page.getByText("Written by Lingua from public reports")).toBeVisible();
  await expect(page.getByRole("link", { name: "Example Rail: Service notice" })).toHaveAttribute("href", "https://example.com/notice");

  await page.getByRole("button", { name: /Medium/ }).click();
  await expect(page.getByRole("button", { name: /Medium/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("coverage")).toContainText("You know 60%");
  await expect(page.getByTestId("correction")).toHaveCount(0);
});

test("reader explains a missing article", async ({ page }) => {
  await page.route("**/api/articles/gone*", (route) => route.fulfill({ status: 404, json: { error: "article_not_found" } }));
  await page.goto("/dashboard/reading/news/gone");
  await expect(page.getByText("This article isn't available.")).toBeVisible();
});
