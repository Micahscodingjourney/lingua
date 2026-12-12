"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TopBar } from "./ui";
import { percent, TIER_LABELS, type ArticleTier, type ReaderArticle, type ReaderToken } from "@/lib/lingua/articles";

/** One word: furigana over unknown kanji, a green underline on words the learner can read, tap for a gloss. */
function Word({ token, active, onTap }: { token: ReaderToken; active: boolean; onTap: () => void }) {
  const tappable = Boolean(token.reading || token.meaning);
  const body = token.furigana ? (
    <ruby>
      {token.text}
      <rt className="text-[0.5em] text-ink-soft">{token.furigana}</rt>
    </ruby>
  ) : (
    token.text
  );
  if (!tappable) return <span>{body}</span>;
  return (
    <button
      type="button"
      onClick={onTap}
      data-known={token.known ? "true" : undefined}
      className={`rounded px-px transition-colors ${active ? "bg-forest-100" : ""} ${
        token.known ? "underline decoration-forest-500/60 decoration-2 underline-offset-[0.3em]" : ""
      }`}
    >
      {body}
    </button>
  );
}

/** Render a token list, splitting paragraphs on blank lines inside token text. */
function Paragraphs({ tokens, active, setActive }: { tokens: ReaderToken[]; active: number | null; setActive: (i: number | null) => void }) {
  const paras: { token: ReaderToken; i: number }[][] = [[]];
  tokens.forEach((token, i) => {
    const parts = token.text.split(/\n{2,}/);
    parts.forEach((part, j) => {
      if (j > 0) paras.push([]);
      if (part) paras[paras.length - 1].push({ token: j === 0 && parts.length === 1 ? token : { ...token, text: part }, i });
    });
  });
  return (
    <>
      {paras
        .filter((p) => p.length)
        .map((p, k) => (
          <p key={k} className="font-jp text-xl leading-[2.4]" lang="ja">
            {p.map(({ token, i }, n) => (
              <Word key={`${i}-${n}`} token={token} active={active === i} onTap={() => setActive(active === i ? null : i)} />
            ))}
          </p>
        ))}
    </>
  );
}

export default function ArticleReader({ id }: { id: string }) {
  const [tier, setTier] = useState<ArticleTier | null>(null);
  const [article, setArticle] = useState<ReaderArticle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/articles/${encodeURIComponent(id)}${tier ? `?tier=${tier}` : ""}`)
      .then(async (r) => {
        const body = await r.json();
        if (!live) return;
        if (!r.ok) setError(body.error === "article_not_found" ? "This article isn't available." : "Couldn't load this article.");
        else setArticle(body);
      })
      .catch(() => live && setError("Couldn't load this article."));
    return () => {
      live = false;
    };
  }, [id, tier]);

  const gloss = active !== null && article ? article.tokens[active] : null;

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="Read the news" backHref="/dashboard/reading/news" />
      {error ? (
        <p role="status" className="px-5 text-ink-soft">
          {error}
        </p>
      ) : !article ? (
        <p className="px-5 text-ink-soft">Loading…</p>
      ) : (
        <article className="flex flex-1 flex-col gap-5 px-5 pb-40">
          {article.correction && (
            <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900" data-testid="correction">
              <strong>Correction:</strong> {article.correction}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Difficulty">
            {article.tiers.map((t) => (
              <button
                key={t.tier}
                type="button"
                aria-pressed={t.tier === article.tier}
                onClick={() => {
                  setActive(null);
                  setTier(t.tier);
                }}
                className={`rounded-full px-3 py-1 text-sm ${
                  t.tier === article.tier ? "bg-forest-700 text-white" : "bg-paper-2 text-ink-soft"
                }`}
              >
                {TIER_LABELS[t.tier]} · {percent(t.coverage)}
              </button>
            ))}
          </div>

          <p className="text-sm text-ink-soft" data-testid="coverage">
            You know {percent(article.coverage)} of the characters here.
            {article.assisted && " Furigana is on for words you haven't learned yet."}
          </p>

          <h1 className="font-jp text-3xl leading-[2.2]" lang="ja">
            <Word token={article.title} active={false} onTap={() => {}} />
          </h1>
          <p className="-mt-3 text-xs text-ink-soft">{article.publishedOn}</p>

          <Paragraphs tokens={article.tokens} active={active} setActive={setActive} />

          <footer className="mt-4 flex flex-col gap-2 border-t border-paper-2 pt-4 text-sm text-ink-soft">
            <p>Written by Lingua from public reports, in our own words.</p>
            <h2 className="font-jp font-semibold text-ink" lang="ja">
              参考
            </h2>
            <ul className="flex flex-col gap-1">
              {article.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                    {s.outlet}: {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </footer>
        </article>
      )}

      <AnimatePresence>
        {gloss && (
          <motion.div
            key={active}
            role="dialog"
            aria-label="Word meaning"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 mx-auto max-w-md rounded-2xl bg-white p-4 shadow-card"
          >
            <p className="font-jp text-2xl" lang="ja">
              {gloss.text} {gloss.reading && <span className="text-base text-ink-soft">{gloss.reading}</span>}
            </p>
            {gloss.meaning && <p className="text-ink-soft">{gloss.meaning}</p>}
            {gloss.known && <p className="mt-1 text-xs font-semibold text-forest-700">You&apos;ve learned every character in this word.</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
