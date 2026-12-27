import type { Metadata } from "next";
import { Library } from "@/components/lingua/watch/Library";
import { parseYouTubeLink, videoUrl } from "@/lib/lingua/watch/youtube";

export const metadata: Metadata = { title: "Watch · Lingua", description: "Bring any Japanese YouTube video and learn its words as you watch." };

/** Videos arrive in `link` from the bookmark, and somewhere in these three from a phone's share menu (app/manifest.ts). */
type Shared = Partial<Record<"link" | "text" | "title", string | string[]>>;

export default async function WatchPage({ searchParams }: { searchParams: Promise<Shared> }) {
  const { link, text, title } = await searchParams;
  const given = [link, text, title].flat().filter(Boolean).join(" ").slice(0, 2000);
  const video = parseYouTubeLink(given);
  return <Library link={video ? videoUrl(video.id, video.startMs) : given} />;
}
