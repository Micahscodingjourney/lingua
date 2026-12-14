import { describe, expect, it } from "vitest";
import { fitScale, shrinkPhoto, UPLOAD_TARGET_BYTES } from "@/lib/lingua/shrink-photo";

describe("fitScale", () => {
  it("scales the long edge down to 3000 px", () => {
    expect(fitScale(4032, 3024)).toBeCloseTo(3000 / 4032);
    expect(fitScale(3024, 4032)).toBeCloseTo(3000 / 4032);
  });
  it("never upscales", () => {
    expect(fitScale(1200, 900)).toBe(1);
    expect(fitScale(3000, 2000)).toBe(1);
  });
});

describe("shrinkPhoto", () => {
  it("returns small photos untouched", async () => {
    const f = new File([new Uint8Array(1000)], "a.jpg", { type: "image/jpeg" });
    expect(await shrinkPhoto(f)).toBe(f);
  });
  it("keeps the target under Vercel's 4.5 MB body limit", () => {
    expect(UPLOAD_TARGET_BYTES).toBeLessThan(4.5 * 1000 * 1000);
  });
});
