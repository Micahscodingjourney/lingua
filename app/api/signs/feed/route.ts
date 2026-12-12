/**
 * GET /api/signs/feed?category=trains&limit=20
 * "Japan in the Wild": sign items whose highlighted word uses only learned
 * characters. The filter runs in the get_sign_feed RPC (as the caller).
 * Photos are in a private bucket, so each item gets a 1-hour signed URL.
 * Readings, meanings and answers are not sent until the learner answers.
 */
import { NextResponse } from "next/server";
import { errorResponse, getLearnedSet, getModules, getProfile, HttpError, requireUser } from "@/lib/server/db";
import { computeProgress } from "@/lib/server/progress";
import { toFeedItem, type SignFeedRow } from "@/lib/server/signs";

// TODO(signs): signed URLs expire, so offline sign review in the PWA will need
// photos cached as blobs or a longer-lived public CDN path.
const SIGNED_URL_TTL_S = 3600;

export async function GET(req: Request) {
  try {
    const { supabase, user } = await requireUser();
    const params = new URL(req.url).searchParams;
    const [profile, learned, modules] = await Promise.all([getProfile(supabase, user.id), getLearnedSet(supabase, user.id), getModules(supabase)]);
    if (!computeProgress(modules, learned, profile.current_tier).signQuizUnlocked) throw new HttpError(403, "sign_quiz_locked");

    const { data, error } = await supabase.rpc("get_sign_feed", {
      p_user: user.id,
      p_limit: Math.min(Number(params.get("limit") ?? 20) || 20, 50),
      p_category: params.get("category"),
    });
    if (error) throw error;
    const rows = (data ?? []) as SignFeedRow[];

    const paths = [...new Set(rows.filter((r) => !r.image_url).map((r) => r.storage_path))];
    const signed = new Map<string, string>();
    if (paths.length) {
      const { data: urls, error: urlErr } = await supabase.storage.from("signs").createSignedUrls(paths, SIGNED_URL_TTL_S);
      if (urlErr) throw urlErr;
      for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
    }
    const items = rows
      .map((r) => ({ r, url: r.image_url ?? signed.get(r.storage_path) }))
      .filter((x): x is { r: SignFeedRow; url: string } => !!x.url)
      .map(({ r, url }) => toFeedItem(r, url));
    return NextResponse.json({ items });
  } catch (e) {
    return errorResponse(e, "/api/signs/feed");
  }
}
