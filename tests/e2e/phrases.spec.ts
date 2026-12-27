import type { Page } from "@playwright/test";
import { getDeck, type Phrase } from "../../lib/phrases";
import { expect, follow, say, test, withPhrases } from "./support/phrases";

const deck = getDeck("first-words")!;
const ids = deck.phrases.map((p) => p.id);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
/** A card on the karuta mat. */
const card = (page: Page, p: Phrase) => button(page, p.meaning);
/** Cards are taken the moment they're touched. */
const touch = (page: Page, p: Phrase) => card(page, p).dispatchEvent("pointerdown", { button: 0 });
const sayAloud = async (page: Page, text: string) => {
  await say(page, text);
  await button(page, /^(Tap and say it|Try again)$/).click();
};

test("learns four phrases: guess, find by ear, then say from memory", async ({ page }) => {
  // Twelve steps, and a voice speaks in each.
  test.slow();
  await page.goto("/dashboard/immerse");
  await page.getByRole("link", { name: /Phrase cards/ }).click();
  await page.getByRole("link", { name: /Learn 4 new phrases/ }).click();

  const four = deck.phrases.slice(0, 4);
  for (const p of four) {
    await button(page, p.meaning).click();
    await expect(page.getByText("You worked it out")).toBeVisible();
    await sayAloud(page, p.text);
    await expect(page.getByText("Spot on")).toBeVisible();
    await button(page, "Next").click();
  }

  const read = await follow(page);
  await button(page, "Start the reading").click();
  for (let i = 0; i < four.length; i++) await touch(page, await read());

  for (const p of four) {
    await expect(page.getByText("Say it from memory")).toBeVisible();
    await sayAloud(page, p.text);
    await expect(page.getByText("Spot on")).toBeVisible();
    await button(page, "Next").click();
  }
  await expect(page.getByRole("heading", { name: "4 new cards are yours" })).toBeVisible();

  await page.getByRole("link", { name: "See the deck" }).click();
  await expect(page.getByText("4 / 12")).toBeVisible();
  await expect(page.getByRole("button", { name: `${four[0].text}: ${four[0].meaning}` })).toBeVisible();
});

test("touching the wrong card shows the right one, and the phrase is read again", async ({ page }) => {
  await withPhrases(page, ids.slice(0, 4), { hear: true });
  await page.goto("/dashboard/phrases/review");
  const read = await follow(page);
  await button(page, "Start the reading").click();

  const first = await read();
  const other = deck.phrases.slice(0, 4).find((p) => p.id !== first.id)!;
  await touch(page, other);
  await expect(page.getByText("お手つき")).toBeVisible();
  await expect(card(page, other)).toBeDisabled();
  await read(); // It's said again.
  await touch(page, first);

  await expect(page.getByText("We'll read it again at the end.")).toBeVisible();
  const rest: string[] = [];
  for (let i = 0; i < 4; i++) {
    const p = await read();
    rest.push(p.id);
    // Its card was taken the first time round.
    if (p.id === first.id) break;
    await touch(page, p);
  }
  expect(rest[3]).toBe(first.id);
});

test("karuta reads phrases that aren't on the mat", async ({ page, viewport }) => {
  await withPhrases(page, [...ids, ...getDeck("at-the-counter")!.phrases.map((p) => p.id)]);
  await page.goto("/dashboard/phrases/karuta");
  await expect(page.getByText("Some won't be here.")).toBeVisible();
  const read = await follow(page);
  await button(page, "Start the reading").click();
  // Tall screens get three rows of cards, others two.
  const [readings, missing] = viewport!.height >= 740 ? [9, 2] : [5, 1];
  let absent = 0;
  for (let i = 0; i < readings; i++) {
    const p = await read();
    if (await card(page, p).count()) await touch(page, p);
    else {
      absent++;
      await button(page, "Not here").click();
      await expect(page.getByText("Right. That one isn't here.")).toBeVisible();
    }
  }
  expect(absent).toBe(missing);
  await expect(page.getByRole("heading", { name: "Every card is yours" })).toBeVisible();
});

test.describe("saying a phrase from memory", () => {
  test.beforeEach(async ({ page }) => {
    await withPhrases(page, ids.slice(0, 1), { say: true });
    await page.goto("/dashboard/phrases/review");
    await expect(page.getByText("Say it from memory")).toBeVisible();
  });

  test("shows what was heard, and doesn't take the machine's word for it", async ({ page }) => {
    await sayAloud(page, "さようなら");
    await expect(page.getByText("That sounded like さようなら")).toBeVisible();
    await button(page, "I said it right").click();
    await button(page, "Next").click();
    await expect(page.getByRole("heading", { name: "1 phrase refreshed" })).toBeVisible();
  });

  test("lets the learner be the judge when the microphone hears nothing", async ({ page }) => {
    await sayAloud(page, "");
    await expect(page.getByText("Didn't catch that.")).toBeVisible();
    await sayAloud(page, "");
    await button(page, "I've said it. Turn the card").click();
    await expect(page.getByText("Did you have it?")).toBeVisible();
    await button(page, "I had it").click();
    await expect(page.getByRole("heading", { name: "1 phrase refreshed" })).toBeVisible();
  });

  test("can be built from tiles instead", async ({ page }) => {
    await button(page, "Can't talk now").click();
    for (const kana of "すみません") await button(page, kana).first().click();
    await expect(page.getByText("Got there")).toBeVisible();
  });
});

test("holds a conversation, then plays it back", async ({ page }) => {
  test.slow();
  await page.goto("/dashboard/phrases/first-words/talk");
  await button(page, "Start talking").click();
  for (const line of deck.dialogue.lines.filter((l) => l.who === "you")) {
    await expect(page.getByText(line.meaning, { exact: true })).toBeVisible();
    await sayAloud(page, line.text);
    await expect(page.getByText("Spot on")).toBeVisible();
    await button(page, "Next").click();
  }
  await expect(page.getByRole("heading", { name: "You just held a conversation" })).toBeVisible();
  await button(page, "Hear it all").click();
  await expect(button(page, "Stop")).toBeVisible();
  await expect(button(page, "Hear it all")).toBeVisible({ timeout: 15_000 });

  // Talking teaches nothing by itself: the deck still has all its cards to learn.
  await page.getByRole("link", { name: "Back to the deck" }).click();
  await expect(page.getByText("0 / 12")).toBeVisible();
});

test("deleting an account takes its cards off the phone", async ({ page, context }) => {
  await withPhrases(page, ids.slice(0, 1));
  await page.goto("/dashboard/phrases");
  const kept = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("lingua:")));
  expect(await kept()).toHaveLength(1);
  await context.clearCookies({ name: "sb-127-auth-token" });
  await page.goto("/login?deleted=1");
  await expect(page.getByText("Your account and progress were deleted.")).toBeVisible();
  await expect.poll(kept).toHaveLength(0);
});
