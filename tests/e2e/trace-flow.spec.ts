import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./support/auth";

// The core M1 loop on a phone: open あ, trace it stroke by stroke with real
// touch input on the mobile project (mouse on desktop), and get graded.

type Pt = { x: number; y: number };
const strokeData = (char: string) =>
  JSON.parse(readFileSync(path.join(__dirname, "../../public/stroke-data", `${char.codePointAt(0)!.toString(16)}.json`), "utf8")) as {
    strokes: string[];
    medians: number[][][];
  };

/** Hanzi Writer's Positioner for a square box (1024 units, y from -124 to 900). Padding matches TraceCard. */
function toScreen(box: { x: number; y: number; width: number }, [px, py]: number[]): Pt {
  const size = box.width;
  const padding = Math.round(size * 0.08);
  const scale = (size - 2 * padding) / 1024;
  const xOffset = padding;
  const yOffset = 124 * scale + padding;
  return { x: box.x + px * scale + xOffset, y: box.y + size - yOffset - py * scale };
}

function densify(pts: Pt[], n = 4): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++)
    for (let k = 0; k < n; k++) out.push({ x: pts[i].x + ((pts[i + 1].x - pts[i].x) * k) / n, y: pts[i].y + ((pts[i + 1].y - pts[i].y) * k) / n });
  out.push(pts[pts.length - 1]);
  return out;
}

async function drawStroke(page: Page, pts: Pt[], touch: boolean) {
  const path = densify(pts);
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    const tp = (p: Pt) => [{ x: p.x, y: p.y, id: 1 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: tp(path[0]) });
    for (const p of path.slice(1)) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: tp(p) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(path[0].x, path[0].y);
    await page.mouse.down();
    for (const p of path.slice(1)) await page.mouse.move(p.x, p.y);
    await page.mouse.up();
  }
  await page.waitForTimeout(150);
}

test.describe("tracing あ", () => {
  // First load compiles the route in dev mode, and touch input goes event by event.
  test.describe.configure({ timeout: 60_000 });

  test.beforeEach(async ({ page }) => {
    await page.goto("/dashboard/trace/hiragana");
    await expect(page).toHaveURL(/\/dashboard\/trace\/hiragana$/);
    await page.getByRole("tab", { name: "Trace" }).click();
    await expect(page.getByRole("img", { name: "Write あ" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Stroke results" }).getByRole("listitem")).toHaveCount(3);
  });

  test("a clean trace of all 3 strokes grades 100%", async ({ page }, info) => {
    const touch = info.project.name === "mobile";
    const box = (await page.getByRole("img", { name: "Write あ" }).boundingBox())!;
    const { medians } = strokeData("あ");
    for (const m of medians) await drawStroke(page, m.map((p) => toScreen(box, p)), touch);
    await expect(page.getByText(/· 100%/)).toBeVisible();
    // Every stroke cell is marked right first try.
    const cells = page.getByRole("list", { name: "Stroke results" }).getByRole("listitem");
    for (let i = 0; i < 3; i++) await expect(cells.nth(i)).toHaveClass(/forest/);
  });

  test("a stroke drawn backwards is rejected and the cell turns red", async ({ page }, info) => {
    const touch = info.project.name === "mobile";
    const box = (await page.getByRole("img", { name: "Write あ" }).boundingBox())!;
    const first = strokeData("あ").medians[0].map((p) => toScreen(box, p)).reverse();
    await drawStroke(page, first, touch);
    await expect(page.getByText(/Check where stroke 1 starts/)).toBeVisible();
    await expect(page.getByRole("list", { name: "Stroke results" }).getByRole("listitem").first()).toHaveClass(/shu/);
  });

  test("the page fits a phone screen without sideways scroll", async ({ page }) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
