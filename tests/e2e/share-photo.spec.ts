import { expect, test } from "./support/auth";

// Sharing a real-world photo: pick a file, choose what it is, agree to the
// terms, send. The upload route is stubbed; its server side has unit tests.

// A 1x1 PNG is enough for the picker; the server would reject it as too small.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");

test("send needs a photo and agreement, then confirms", async ({ page }, info) => {
  let sent: string | null = null;
  await page.route("**/api/signs/upload", async (route) => {
    sent = route.request().postData();
    await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: "x", status: "pending" }) });
  });
  await page.goto("/dashboard/signs/share");
  const send = page.getByRole("button", { name: "Send for review" });
  await expect(send).toBeDisabled();

  await page.getByLabel("Photo", { exact: true }).setInputFiles({ name: "menu.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Packaging" }).click();
  await expect(send).toBeDisabled();
  await page.getByLabel("I agree to these terms").check();
  await page.screenshot({ path: info.outputPath("share.png"), fullPage: true });
  await send.click();

  await expect(page.getByRole("heading", { name: "Photo sent for review" })).toBeVisible();
  expect(sent).toContain('name="kind"\r\n\r\npackaging');
  expect(sent).toContain('name="category"\r\n\r\nshops');
  expect(sent).toContain('name="accept_terms"');
});

test("shows the server's reason when a photo is refused", async ({ page }) => {
  await page.route("**/api/signs/upload", (route) =>
    route.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ error: "photo_too_small" }) }),
  );
  await page.goto("/dashboard/signs/share");
  await page.getByLabel("Photo", { exact: true }).setInputFiles({ name: "tiny.png", mimeType: "image/png", buffer: PNG });
  await page.getByLabel("I agree to these terms").check();
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText("That photo is too small to read", { exact: false })).toBeVisible();
});

test("the photos page explains credits and removal", async ({ page }) => {
  await page.goto("/photos");
  await expect(page.getByRole("heading", { name: "Asking for a photo to be removed" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Send a removal request" })).toHaveAttribute("href", /issues\/new/);
});
