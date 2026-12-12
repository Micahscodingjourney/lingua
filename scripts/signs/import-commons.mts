/**
 * Import Wikimedia Commons photos into the sign feed's review queue.
 *
 *   node scripts/signs/import-commons.mts --category "Shop signs in Japan" \
 *     --kind sign --sign-category streets --limit 25 [--dry-run]
 *
 * Keeps only CC0, public domain, CC BY and CC BY-SA files (no NC or ND),
 * downloads a copy scaled to 2560 px, uploads it to the private `signs`
 * bucket under curated/commons/, and inserts a `pending` signs row with
 * licence, author, title and source link. Files already imported are
 * skipped. An admin then runs tagging, checks for faces and plates, and
 * approves. Commons asks API clients for a descriptive User-Agent.
 *
 * Env (not needed for --dry-run): NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
 */
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { categoryQuery, COMMONS_API, toCandidate, type CommonsCandidate, type CommonsPage } from "../../lib/server/commons.ts";

const KINDS = ["sign", "menu", "packaging", "notice", "board"] as const;
const UA = "LinguaReadingApp/0.1 (Commons importer; https://github.com/Micahscodingjourney/lingua)";

const { values: a } = parseArgs({
  options: {
    category: { type: "string" },
    kind: { type: "string", default: "sign" },
    "sign-category": { type: "string", default: "streets" },
    limit: { type: "string", default: "25" },
    "dry-run": { type: "boolean", default: false },
  },
});
if (!a.category) {
  console.error('Usage: node scripts/signs/import-commons.mts --category "Shop signs in Japan" [--kind sign] [--sign-category streets] [--limit 25] [--dry-run]');
  process.exit(2);
}
const kind = a.kind as (typeof KINDS)[number];
if (!KINDS.includes(kind)) throw new Error(`--kind must be one of ${KINDS.join(", ")}`);
const limit = Math.max(1, Number(a.limit) || 25);

async function api(params: URLSearchParams): Promise<{ query?: { pages?: CommonsPage[] }; continue?: Record<string, string> }> {
  const res = await fetch(`${COMMONS_API}?${params}`, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`Commons API HTTP ${res.status}`);
  return res.json();
}

const found: CommonsCandidate[] = [];
const skipped = new Map<string, number>();
let cont: Record<string, string> | undefined;
do {
  const page = await api(categoryQuery(a.category, { cont }));
  for (const p of page.query?.pages ?? []) {
    const c = toCandidate(p, kind, a["sign-category"]!);
    if ("skip" in c) skipped.set(c.skip, (skipped.get(c.skip) ?? 0) + 1);
    else if (found.length < limit) found.push(c);
  }
  cont = page.continue;
} while (cont && found.length < limit);

console.log(`${found.length} usable files; skipped: ${JSON.stringify(Object.fromEntries(skipped))}`);
if (a["dry-run"]) {
  for (const c of found) console.log(`${c.license.padEnd(14)} ${c.width}x${c.height}  ${c.title}  (${c.author})`);
  process.exit(0);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or use --dry-run");
const db = createClient(url, key, { auth: { persistSession: false } });

const { data: existing, error: exErr } = await db.from("signs").select("source_url").in("source_url", found.map((c) => c.source_url));
if (exErr) throw exErr;
const have = new Set((existing ?? []).map((r: { source_url: string }) => r.source_url));

let added = 0;
for (const c of found) {
  if (have.has(c.source_url)) continue;
  const img = await fetch(c.downloadUrl, { headers: { "User-Agent": UA } });
  if (!img.ok) {
    console.warn(`download failed (${img.status}): ${c.title}`);
    continue;
  }
  const body = Buffer.from(await img.arrayBuffer());
  const contentType = img.headers.get("content-type") ?? "image/jpeg";
  const up = await db.storage.from("signs").upload(c.storage_path, body, { contentType, upsert: true });
  if (up.error) throw up.error;
  const { error } = await db.from("signs").insert({
    storage_path: c.storage_path,
    width: c.width,
    height: c.height,
    category: c.category,
    kind: c.kind,
    title: c.title,
    license: c.license,
    license_url: c.license_url,
    author: c.author,
    source_url: c.source_url,
    status: "pending",
  });
  if (error) throw error;
  added++;
  console.log(`queued ${c.title}`);
  await new Promise((r) => setTimeout(r, 500)); // be gentle with Commons
}
console.log(`${added} photos added to the review queue.`);
