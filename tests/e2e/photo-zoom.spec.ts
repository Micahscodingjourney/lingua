import { expect, test } from "./support/auth";

// Japan in the Wild: the menu photo glides in to the highlighted word,
// and the learner can step back out to the whole photo.

test("zooms into the highlighted menu word and back out", async ({ page }, info) => {
  await page.goto("/dashboard/signs");
  const stage = page.getByTestId("photo-stage");
  await expect(stage).toHaveAttribute("data-zoomed", "true");
  await page.waitForTimeout(1400); // let the glide finish before the screenshot
  await page.screenshot({ path: info.outputPath("zoomed.png") });

  await page.getByRole("button", { name: "Whole photo" }).click();
  await expect(stage).toHaveAttribute("data-zoomed", "false");
  await page.waitForTimeout(1400);
  await page.screenshot({ path: info.outputPath("whole.png") });

  await page.getByRole("button", { name: "oyster" }).click();
  await expect(page.getByText("oyster").last()).toBeVisible();
});

test("levels widen the view, then ask to find the word", async ({ page }, info) => {
  await page.goto("/dashboard/signs");
  await expect(page.getByTestId("sign-level")).toHaveText("Focus");
  await page.getByRole("button", { name: "oyster" }).click();
  await page.getByRole("button", { name: "Skip" }).click();

  // Level 2: still zoomed, but wider than level 1.
  await expect(page.getByTestId("sign-level")).toHaveText("In context");
  await expect(page.getByTestId("photo-stage")).toHaveAttribute("data-zoomed", "true");
  await page.waitForTimeout(1400);
  await page.screenshot({ path: info.outputPath("context.png") });
  await page.getByRole("button", { name: "squid" }).click();
  await page.getByRole("button", { name: "Skip" }).click();

  // Level 3: whole photo, no choices, tap the word.
  await expect(page.getByTestId("sign-level")).toHaveText("Find it");
  await expect(page.getByRole("heading", { name: "Find かき in the photo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "oyster" })).toHaveCount(0);
  await page.getByRole("button", { name: "Word かき" }).click();
  await expect(page.getByText("oyster")).toBeVisible();
  await page.screenshot({ path: info.outputPath("find.png") });
});
