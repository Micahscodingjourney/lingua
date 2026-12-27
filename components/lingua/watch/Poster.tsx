"use client";

import { useState } from "react";
import { thumbnailUrl } from "@/lib/lingua/watch/youtube";
import { ReelIcon } from "./icons";

/** The picture of a video, or an empty reel when YouTube has none. */
export function Poster({ id, className = "" }: { id: string; className?: string }) {
  const [missing, setMissing] = useState(false);
  return (
    <span className={`relative grid aspect-video place-items-center overflow-hidden bg-night-2 text-forest-300 ${className}`}>
      {missing ? (
        <ReelIcon size={26} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- already small, and served by YouTube
        <img src={thumbnailUrl(id)} alt="" loading="lazy" decoding="async" onError={() => setMissing(true)} className="absolute inset-0 h-full w-full object-cover" />
      )}
    </span>
  );
}

/** 終, the end: the learner has seen this one. */
export const FinishedStamp = () => (
  <span aria-hidden="true" lang="ja" className="font-jp absolute bottom-3 left-3 grid h-9 w-9 -rotate-6 place-items-center rounded-lg border-2 border-shu bg-[#fbf8f0] text-lg leading-none font-semibold text-shu">
    終
  </span>
);
