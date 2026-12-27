import { test, expect } from "./support/auth";

const tab = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("navigation").getByRole("link", { name, exact: true });

test("tapping a tab plays the throw, then navigates and moves the highlight", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(tab(page, "Home")).toHaveAttribute("aria-current", "page");
  await tab(page, "Immerse").click();
  // The highlight moves to the tapped tab straight away, before the route changes.
  await expect(tab(page, "Immerse")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/\/dashboard\/immerse/, { timeout: 15_000 });
  await tab(page, "Learn").click();
  await expect(page).toHaveURL(/\/dashboard\/learn/, { timeout: 15_000 });
  await expect(tab(page, "Learn")).toHaveAttribute("aria-current", "page");
});

test("a tab stays lit on the sections that belong to it", async ({ page }) => {
  await page.goto("/dashboard/trace");
  await expect(tab(page, "Learn")).toHaveAttribute("aria-current", "page");
  await page.goto("/dashboard/reading/news");
  await expect(tab(page, "Immerse")).toHaveAttribute("aria-current", "page");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("navigates without the throw", async ({ page }) => {
    await page.goto("/dashboard");
    await tab(page, "Learn").click();
    await expect(page).toHaveURL(/\/dashboard\/learn/, { timeout: 15_000 });
  });
});
