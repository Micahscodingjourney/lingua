import type { Metadata } from "next";
import { Library } from "@/components/lingua/watch/Library";

export const metadata: Metadata = { title: "Watch · Lingua", description: "Bring any Japanese YouTube video and learn its words as you watch." };

/** `?link=` opens straight with a video, for the bookmark that sends YouTube pages here. */
export default async function WatchPage({ searchParams }: { searchParams: Promise<{ link?: string | string[] }> }) {
  const { link } = await searchParams;
  return <Library link={typeof link === "string" ? link.slice(0, 2000) : undefined} />;
}
