"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import type { ShelfVideo } from "@/lib/lingua/watch/client";
import { getScene, SCENE_IDS, type SceneId } from "@/lib/lingua/watch/scenes";
import { PlayIcon } from "./icons";
import { FinishedStamp } from "./Poster";

// The drawings are only needed once somebody is looking.
const StagePoster = dynamic(() => import("./stage/StagePoster"), { ssr: false });

const minutes = (ms: number) => `${Math.max(1, Math.round(ms / 60_000))} min`;

/** Lingua's own short scenes. The next one to watch gets the big card. */
export function SceneCards({ videos }: { videos: ShelfVideo[] }) {
  const finished = new Set(videos.filter((v) => v.finished).map((v) => v.id));
  const next = SCENE_IDS.find((id) => !finished.has(id)) ?? SCENE_IDS[0];
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-5">
      {[next, ...SCENE_IDS.filter((id) => id !== next)].map((id) => (
        <SceneCard key={id} id={id} big={id === next} finished={finished.has(id)} />
      ))}
    </ul>
  );
}

function SceneCard({ id, big, finished }: { id: SceneId; big: boolean; finished: boolean }) {
  const { title, reading, english, teaser, durationMs } = getScene(id);
  return (
    <li className={big ? "col-span-2" : ""}>
      <Link href={`/dashboard/watch/${id}`} className="group block rounded-2xl focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus-visible:outline-none">
        <span className={`relative block aspect-video overflow-hidden bg-[#4a2d1f] shadow-card transition-transform duration-300 group-hover:-translate-y-0.5 ${big ? "rounded-2xl" : "rounded-xl"}`}>
          <StagePoster id={id} />
          {finished && <FinishedStamp />}
          {big && (
            <span aria-hidden="true" className="absolute right-4 bottom-4 grid h-12 w-12 place-items-center rounded-full bg-paper text-forest-700 shadow-card transition-transform duration-300 group-hover:scale-105">
              <PlayIcon size={20} />
            </span>
          )}
        </span>
        <span className="mt-2 flex items-baseline justify-between gap-3">
          <span className={`leading-snug font-semibold ${big ? "text-[17px]" : "text-[15px]"}`}>
            <span lang="ja" className={`font-jp text-forest-700 ${big ? "mr-2" : "block"}`}>
              {title === reading ? title : <ruby>{title}<rt className="text-[0.55em] font-medium">{reading}</rt></ruby>}
            </span>
            {english}
          </span>
          {big && <span className="shrink-0 text-[13px] text-ink-soft">{minutes(durationMs)}</span>}
        </span>
        {big && <span className="mt-0.5 block text-[15px] leading-relaxed text-ink-soft">{teaser}</span>}
      </Link>
    </li>
  );
}
