"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { getShelf, removeVideo, type ShelfVideo } from "@/lib/lingua/watch/client";
import { RUNG_NAMES } from "@/lib/lingua/watch/ladder";
import { getLocalShelf, getLocalWords, mergeShelves, takeOffShelf, unsentIds } from "@/lib/lingua/watch/memory";
import { sendLeftovers } from "@/lib/lingua/watch/saver";
import { isSceneId } from "@/lib/lingua/watch/scenes";
import { Reveal } from "../Reveal";
import { BoxOffice } from "./BoxOffice";
import { SceneCards } from "./SceneCards";
import { Shelf } from "./Shelf";

/** What this device remembers can't be known on the server, so those parts wait for the browser. */
const never = () => () => {};
const useBrowser = () => useSyncExternalStore(never, () => true, () => false);

const Heading = ({ children, aside }: { children: ReactNode; aside?: ReactNode }) => (
  <div className="mb-3 flex items-baseline justify-between gap-3">
    <h2 className="text-xs font-semibold tracking-[0.18em] text-forest-500 uppercase">{children}</h2>
    {aside}
  </div>
);

export function Library({ link }: { link?: string }) {
  const here = useBrowser();
  return (
    <div data-wide className="mx-auto max-w-md px-5 pt-12 pb-6 lg:max-w-5xl">
      <Reveal className="mb-6">
        <p className="text-xs font-semibold tracking-[0.18em] text-forest-500 uppercase">
          Night cinema <span lang="ja" className="font-jp tracking-normal">夜の映画館</span>
        </p>
        <h1 className="mt-1 font-display text-4xl leading-tight">What are we watching?</h1>
      </Reveal>

      <div className="space-y-9 lg:grid lg:grid-cols-2 lg:items-start lg:gap-12 lg:space-y-0">
        <Reveal order={1} className="lg:sticky lg:top-10">
          <BoxOffice link={link} />
          <FromYouTube />
        </Reveal>
        <div className="space-y-9">
          {here ? <Mine /> : <Scenes videos={[]} />}
          <Ideas />
          <p className="text-[13px] leading-relaxed text-ink-soft">
            Videos play in YouTube&apos;s own player, so by watching here you agree to{" "}
            <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
              YouTube&apos;s Terms of Service
            </a>{" "}
            and Lingua&apos;s{" "}
            <Link href="/privacy" className="underline underline-offset-2 hover:text-ink">
              privacy policy
            </Link>
            . Lingua writes the subtitles by listening to the video with Google&apos;s Gemini, for people aged 18 and over, or uses the transcript you paste. Dictionary: JMdict by the EDRDG. Word frequencies: wordfreq by Robyn Speer. Voices in the short scenes: VOICEVOX Nemo.
          </p>
        </div>
      </div>
    </div>
  );
}

function Scenes({ videos, isNew = true }: { videos: ShelfVideo[]; isNew?: boolean }) {
  return (
    <Reveal order={2}>
      <Heading aside={<span className="text-[13px] text-ink-soft">Made for Lingua</span>}>Short scenes</Heading>
      {isNew && <p className="mb-4 text-[15px] leading-relaxed text-ink-soft">New to this? Start here. One minute of easy Japanese, and you play along.</p>}
      <SceneCards videos={videos} />
    </Reveal>
  );
}

/** The shelf and the words so far. Shows this device's copy at once, then adds what the server knows. */
function Mine() {
  const [videos, setVideos] = useState(getLocalShelf);
  const [words] = useState(getLocalWords);
  useEffect(() => {
    let gone = false;
    sendLeftovers()
      .then(getShelf)
      .then((r) => !gone && setVideos((mine) => mergeShelves(r.videos, mine, new Set(unsentIds()))))
      .catch(() => {}); // Offline, or signed out: this device's copy will do.
    return () => {
      gone = true;
    };
  }, []);
  const remove = (id: string) => {
    setVideos((all) => all.filter((v) => v.id !== id));
    takeOffShelf(id);
    removeVideo(id).catch(() => {});
  };

  const films = videos.filter((v) => !isSceneId(v.id));
  return (
    <>
      {!films.length && <Scenes videos={videos} isNew={!videos.length} />}
      {films.length > 0 && (
        <Reveal order={2}>
          <Heading>Your films</Heading>
          <Shelf videos={films} onRemove={remove} />
        </Reveal>
      )}
      {words.length > 0 && (
        <Reveal order={3}>
          <Heading aside={<span className="text-[13px] text-ink-soft tabular-nums">{words.length} so far</span>}>Words from your films</Heading>
          <Rungs counts={([1, 2, 3, 4] as const).map((rung) => ({ name: RUNG_NAMES[rung], n: words.filter((w) => w.rung === rung).length }))} />
        </Reveal>
      )}
      {films.length > 0 && <Scenes videos={videos} isNew={false} />}
    </>
  );
}

/** How many words stand on each step, from first met to yours. */
function Rungs({ counts }: { counts: { name: string; n: number }[] }) {
  const most = Math.max(1, ...counts.map((c) => c.n));
  const COLOR = ["bg-kin/45", "bg-kin", "bg-forest-300", "bg-forest-500"];
  return (
    <ul className="grid grid-cols-4 gap-2.5 rounded-2xl border border-rule bg-white px-4 pt-4 pb-3 shadow-[0_1px_0_var(--color-rule)]">
      {counts.map(({ name, n }, i) => (
        <li key={name} className="flex flex-col items-center gap-1 text-center">
          <span aria-hidden="true" className="flex h-14 w-full items-end">
            <span className={`w-full rounded-t-lg rounded-b-sm ${COLOR[i]}`} style={{ height: `${Math.max(6, (n / most) * 100)}%` }} />
          </span>
          <span className="font-display text-xl leading-none tabular-nums">{n}</span>
          <span className="text-xs font-medium text-ink-soft">{name}</span>
        </li>
      ))}
    </ul>
  );
}

const IDEAS = [
  { ja: "東京 散歩", en: "Walks in Tokyo" },
  { ja: "簡単 レシピ", en: "Easy recipes" },
  { ja: "猫 日常", en: "Cats at home" },
  { ja: "一人暮らし vlog", en: "Daily life" },
  { ja: "電車の旅", en: "Train trips" },
  { ja: "昔話 アニメ", en: "Folk tales" },
  { ja: "日本語 ゆっくり", en: "Slow Japanese" },
];

function Ideas() {
  return (
    <Reveal order={4}>
      <Heading>Nothing in mind?</Heading>
      <p className="mb-3 text-[15px] leading-relaxed text-ink-soft">Search YouTube in Japanese, then copy the link of one you like.</p>
      <ul className="flex flex-wrap gap-2">
        {IDEAS.map((i) => (
          <li key={i.ja}>
            <a
              href={`https://www.youtube.com/results?search_query=${encodeURIComponent(i.ja)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-2xl border border-rule bg-white px-3.5 py-2 shadow-[0_1px_0_var(--color-rule)] transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-forest-300 focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:outline-none"
            >
              <span lang="ja" className="font-jp block text-[15px] leading-tight font-medium text-forest-700">
                {i.ja}
              </span>
              <span className="text-[12px] text-ink-soft">{i.en}</span>
            </a>
          </li>
        ))}
      </ul>
    </Reveal>
  );
}

/** Shorter ways over from YouTube: its share menu on Android, a bookmark on a computer. */
function FromYouTube() {
  const here = useBrowser();
  if (!here) return null;
  if (/Android/.test(navigator.userAgent)) {
    const installed = matchMedia("(display-mode: standalone)").matches;
    return (
      <p className="mt-4 px-1 text-[13px] leading-snug text-ink-soft">
        {installed ? "In the YouTube app, tap Share and pick Lingua." : "Install Lingua from Chrome's menu, and the YouTube app can share videos straight to it."}
      </p>
    );
  }
  const code = `javascript:location.href=${JSON.stringify(`${location.origin}/dashboard/watch?link=`)}+encodeURIComponent(location.href)`;
  return (
    <div className="mt-5 hidden items-center gap-4 px-1 text-[13px] leading-snug text-ink-soft [@media(hover:hover)_and_(min-width:1024px)]:flex">
      <a
        // React refuses javascript: links, and this one is meant to be dragged away, not clicked.
        ref={(a) => a?.setAttribute("href", code)}
        onClick={(e) => e.preventDefault()}
        className="shrink-0 cursor-grab rounded-full border-2 border-dashed border-forest-300 bg-white px-4 py-2 text-sm font-semibold text-forest-700"
      >
        Watch in Lingua
      </a>
      <p>Drag this to your bookmarks bar. On any YouTube video, one click brings it here.</p>
    </div>
  );
}
