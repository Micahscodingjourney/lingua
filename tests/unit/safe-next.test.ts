import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/supabase/safe-next";

describe("safeNext", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/dashboard/review")).toBe("/dashboard/review");
    expect(safeNext("/dashboard?tab=1")).toBe("/dashboard?tab=1");
  });
  it("falls back to the dashboard for anything else", () => {
    for (const bad of [null, "", "@evil.com", "//evil.com", "/\\evil.com", "https://evil.com", "evil.com"]) {
      expect(safeNext(bad)).toBe("/dashboard");
    }
  });
});
