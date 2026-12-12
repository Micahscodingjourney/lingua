// Minimal stand-in for the Supabase API, so e2e tests can run signed in
// without a real project. Only the calls the app makes on page load are
// covered: auth/v1/user (middleware) and empty results for REST reads.
import { createServer } from "node:http";

export const E2E_TOKEN = "e2e-access-token";
export const E2E_USER = {
  id: "00000000-0000-4000-8000-00000000e2e0",
  aud: "authenticated",
  role: "authenticated",
  email: "e2e@lingua.test",
  user_metadata: { name: "E2E Learner" },
  app_metadata: { provider: "email" },
  created_at: "2026-12-01T00:00:00Z",
};

const port = Number(process.env.FAKE_SUPABASE_PORT || 54321);

createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${port}`);
  const json = (status, body) => {
    res.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*" });
    res.end(JSON.stringify(body));
  };
  if (req.method === "OPTIONS") return json(204, {});
  if (url.pathname === "/health") return json(200, { ok: true });
  if (url.pathname === "/auth/v1/user") {
    const signedIn = req.headers.authorization === `Bearer ${E2E_TOKEN}`;
    return signedIn ? json(200, E2E_USER) : json(401, { code: 401, msg: "invalid JWT" });
  }
  if (url.pathname.startsWith("/auth/v1/")) return json(200, {});
  if (url.pathname.startsWith("/rest/v1/")) return json(200, req.method === "GET" ? [] : {});
  json(404, { error: "not stubbed", path: url.pathname });
}).listen(port, "127.0.0.1", () => console.log(`fake supabase on ${port}`));
