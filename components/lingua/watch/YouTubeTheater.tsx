"use client";

import { YouTubeScreen } from "@/lib/lingua/watch/youtubeScreen";
import { WatchTheater } from "./WatchTheater";

export function YouTubeTheater({ id, startMs }: { id: string; startMs: number }) {
  return <WatchTheater id={id} makeScreen={(box) => new YouTubeScreen(box, id, startMs)} options={{ startMs }} />;
}
