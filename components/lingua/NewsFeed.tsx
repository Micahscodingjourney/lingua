"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TopBar } from "./ui";
import { percent, TIER_LABELS, type FeedArticle } from "@/lib/lingua/articles";

/** Easy-Japanese news written by Lingua, each at the hardest version the learner can read. */
export default function NewsFeed() {
  const [items, setItems] = useState<FeedArticle[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch("/api/articles")
      .then(async (r) => (r.ok ? setItems((await r.json()).items ?? []) : setError(true)))
      .catch(() => setError(true));
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="Read the news" backHref="/dashboard/reading" />
      <div className="flex flex-col gap-3 px-5 pb-8">
        {error && <p className="text-ink-soft">Couldn&apos;t load articles. Try again soon.</p>}
        {items?.length === 0 && <p className="text-ink-soft">No articles yet. New ones arrive as we write them.</p>}
        {items?.map((a) => (
          <Link key={a.article_id} href={`/dashboard/reading/news/${a.article_id}`} className="rounded-2xl bg-white p-4 shadow-card">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">
              {a.topic} · {TIER_LABELS[a.tier]}
            </p>
            <h2 className="font-jp text-xl" lang="ja">
              {a.title}
            </h2>
            <p className="text-sm text-ink-soft">
              {a.published_on} · {a.assisted ? "With furigana" : `You know ${percent(Number(a.coverage))}`}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
