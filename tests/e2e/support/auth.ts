import { test as base } from "@playwright/test";

// Must match tests/e2e/support/fake-supabase.mjs.
const E2E_TOKEN = "e2e-access-token";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";

/** @supabase/ssr reads the session from sb-<first host label>-auth-token. */
function sessionCookie() {
  const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
  const now = Math.floor(Date.now() / 1000);
  const session = {
    access_token: E2E_TOKEN,
    refresh_token: "e2e-refresh-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: now + 3600,
    user: { id: "00000000-0000-4000-8000-00000000e2e0", email: "e2e@lingua.test", aud: "authenticated", role: "authenticated" },
  };
  return { name: `sb-${ref}-auth-token`, value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url") };
}

/** A test whose page starts signed in as the fake e2e learner. */
export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const { name, value } = sessionCookie();
    await page.context().addCookies([{ name, value, url: baseURL! }]);
    await use(page);
  },
});
export { expect } from "@playwright/test";
