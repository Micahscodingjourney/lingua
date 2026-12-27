import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { YouTubeTheater } from "@/components/lingua/watch/YouTubeTheater";
import { isYouTubeId, parseStart } from "@/lib/lingua/watch/youtube";

export const metadata: Metadata = {
  title: "Night cinema · Lingua",
  // YouTube's player needs to know which site it is on.
  referrer: "strict-origin-when-cross-origin",
};
export const viewport: Viewport = { themeColor: "#0f2017" };

export default async function FilmPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { id } = await params;
  if (!isYouTubeId(id)) notFound();
  const { t } = await searchParams;
  return <YouTubeTheater id={id} startMs={parseStart(t ?? null)} />;
}
