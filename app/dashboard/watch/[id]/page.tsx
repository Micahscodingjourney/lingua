import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { SceneTheater } from "@/components/lingua/watch/SceneTheater";
import { YouTubeTheater } from "@/components/lingua/watch/YouTubeTheater";
import { isSceneId } from "@/lib/lingua/watch/scenes";
import { isYouTubeId, parseStart } from "@/lib/lingua/watch/youtube";

export const metadata: Metadata = {
  title: "Night cinema · Lingua",
  // YouTube's player needs to know which site it is on.
  referrer: "strict-origin-when-cross-origin",
};
export const viewport: Viewport = { themeColor: "#0f2017" };

export default async function FilmPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { id } = await params;
  const startMs = parseStart((await searchParams).t ?? null);
  if (isSceneId(id)) return <SceneTheater key={id} id={id} startMs={startMs} />;
  if (!isYouTubeId(id)) notFound();
  return <YouTubeTheater id={id} startMs={startMs} />;
}
