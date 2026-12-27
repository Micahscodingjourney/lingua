/**
 * GET  /api/watch          → { videos, canListen }
 * POST /api/watch { link } → { id, startMs, title, channel }
 *
 * The learner's shelf, and looking up a link before opening it. Titles come
 * from YouTube's public oEmbed endpoint, which also says when a video is
 * missing or its owner doesn't let it play on other sites.
 */
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { parseYouTubeLink, videoUrl } from "@/lib/lingua/watch/youtube";
import { errorResponse, HttpError, requireUser } from "@/lib/server/db";
import { errorFields, log } from "@/lib/server/log";
import { getShelf } from "@/lib/server/watch/learner";
import { canListen } from "@/lib/server/watch/transcribe";

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    return NextResponse.json({ videos: await getShelf(supabase, user.id), canListen: canListen() });
  } catch (e) {
    return errorResponse(e, "/api/watch");
  }
}

const Body = z.object({ link: z.string().max(2000) });
const OEmbed = z.object({ title: z.string().default(""), author_name: z.string().default("") });

export async function POST(req: Request) {
  try {
    await requireUser();
    const { link } = Body.parse(await req.json());
    const ref = parseYouTubeLink(link);
    if (!ref) throw new HttpError(400, "not_a_youtube_link");

    let title = "";
    let channel = "";
    try {
      const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(videoUrl(ref.id))}`, { signal: AbortSignal.timeout(5000) });
      if (res.status === 401 || res.status === 403) throw new HttpError(422, "embedding_off");
      if (res.status === 400 || res.status === 404) throw new HttpError(404, "video_not_found");
      if (res.ok) {
        const info = OEmbed.parse(await res.json());
        title = info.title.slice(0, 300);
        channel = info.author_name.slice(0, 200);
      }
    } catch (e) {
      if (e instanceof HttpError) throw e;
      // A film can be watched without its title, so a slow lookup shouldn't stop anyone.
      log.warn("oembed_failed", errorFields(e));
    }
    return NextResponse.json({ ...ref, title, channel });
  } catch (e) {
    return errorResponse(e, "/api/watch");
  }
}
