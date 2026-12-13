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
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});

test("login page shows a friendly message when Google sign-in fails", async ({ page }) => {
  await page.goto("/login?error=auth_callback_failed");
  // Next.js also renders an empty role="alert" route announcer, so match ours by its text.
  await expect(page.getByRole("alert").filter({ hasText: /didn't finish/ })).toBeVisible();
});

test("Continue with Google goes to Supabase's Google sign-in", async ({ page }) => {
  await page.goto("/login");
  const [request] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/auth/v1/authorize")),
    page.getByRole("button", { name: "Continue with Google" }).click(),
  ]);
  const url = new URL(request.url());
  expect(url.searchParams.get("provider")).toBe("google");
  expect(url.searchParams.get("redirect_to")).toMatch(/^http:\/\/localhost:\d+\/auth\/callback$/);
});
