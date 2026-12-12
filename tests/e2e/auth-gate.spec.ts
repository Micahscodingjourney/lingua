import { expect, test } from "@playwright/test";

// Signed-out flows. These need no Supabase project: the middleware treats a
// failed auth lookup as "no user".

test("root sends a signed-out visitor to login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "lingua" })).toBeVisible();
});

test("dashboard routes are gated behind login", async ({ page }) => {
  for (const path of ["/dashboard", "/dashboard/trace", "/dashboard/trace/hiragana"]) {
    await page.goto(path);
    await expect(page, `${path} should redirect`).toHaveURL(/\/login$/);
  }
});

test("login page fits a phone screen without sideways scroll", async ({ page }) => {
  await page.goto("/login");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.getByPlaceholder("you@example.com")).toBeVisible();
});

test("login form can switch to sign up", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /sign up|create/i }).first().click();
  await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
  await expect(page.locator('input[name="name"]')).toBeVisible();
});
