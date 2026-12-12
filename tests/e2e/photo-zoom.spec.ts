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
