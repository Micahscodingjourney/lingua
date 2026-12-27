"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import type { ShelfVideo } from "@/lib/lingua/watch/client";
import { CloseIcon } from "./icons";
import { Poster } from "./Poster";

function left({ positionMs, durationMs, finished }: ShelfVideo): string {
  if (finished && positionMs < 1000) return "Watched";
  if (!durationMs) return "";
  const minutes = Math.round((durationMs - positionMs) / 60_000);
  return positionMs < 1000 ? `${Math.max(1, minutes)} min` : minutes < 1 ? "Nearly done" : `${minutes} min left`;
}

/** Videos the learner has opened, newest first. */
export function Shelf({ videos, onRemove }: { videos: ShelfVideo[]; onRemove: (id: string) => void }) {
  const still = useReducedMotion();
  /** The first tap on the cross asks, the second one removes. */
  const [asking, setAsking] = useState("");
  return (
    <ul className="-mx-5 flex snap-x snap-mandatory [scrollbar-width:none] scroll-px-5 gap-4 overflow-x-auto px-5 pb-1 lg:mx-0 lg:grid lg:grid-cols-2 lg:gap-x-5 lg:gap-y-7 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
      <AnimatePresence initial={false}>
        {videos.map((v) => (
          <motion.li
            key={v.id}
            layout={!still}
            exit={{ opacity: 0, scale: still ? 1 : 0.9 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="group relative w-[232px] shrink-0 snap-start lg:w-auto"
          >
            <Link href={`/dashboard/watch/${v.id}`} className="block rounded-2xl focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus-visible:outline-none">
              <span className="relative block overflow-hidden rounded-2xl shadow-card transition-transform duration-300 group-hover:-translate-y-0.5">
                <Poster id={v.id} className="w-full" />
                {!!v.durationMs && v.positionMs >= 1000 && (
                  <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1.5 bg-black/45">
                    <span className="block h-full bg-shu" style={{ width: `${Math.min(100, (v.positionMs / v.durationMs) * 100)}%` }} />
                  </span>
                )}
                {v.finished && (
                  <span aria-hidden="true" lang="ja" className="font-jp absolute bottom-3 left-3 grid h-9 w-9 -rotate-6 place-items-center rounded-lg border-2 border-shu bg-[#fbf8f0] text-lg leading-none font-semibold text-shu">
                    終
                  </span>
                )}
              </span>
              <span className="mt-2 line-clamp-2 text-[15px] leading-snug font-semibold" lang={/[ぁ-んァ-ヶ一-龠]/.test(v.title) ? "ja" : undefined}>
                {v.title || "Untitled video"}
              </span>
              <span className="mt-0.5 block truncate text-[13px] text-ink-soft">{[v.channel, left(v)].filter(Boolean).join(" · ")}</span>
            </Link>
            <button
              type="button"
              aria-label={asking === v.id ? `Yes, remove ${v.title || "this video"}` : `Remove ${v.title || "this video"}`}
              onClick={() => (asking === v.id ? onRemove(v.id) : setAsking(v.id))}
              onBlur={() => setAsking("")}
              className={`absolute top-2 right-2 flex h-9 min-w-9 items-center justify-center rounded-full text-[13px] font-semibold text-white transition-colors focus-visible:ring-2 focus-visible:ring-paper focus-visible:outline-none ${asking === v.id ? "bg-shu px-3.5" : "bg-black/55 hover:bg-black/75"}`}
            >
              {asking === v.id ? "Remove?" : <CloseIcon size={16} />}
            </button>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
