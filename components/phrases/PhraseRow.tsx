"use client";

import { ImmerseRow } from "@/components/lingua/ImmerseCard";
import { useProgress } from "@/lib/phrases/progress";
import { duePhraseIds } from "@/lib/phrases/shelf";
import { useNow } from "@/lib/phrases/useNow";

/** The way to the phrase cards from Home. Says so when some are ready to review. */
export function PhraseRow() {
  const { ready, cards } = useProgress();
  const now = useNow();
  const due = ready ? duePhraseIds(cards, now).length : 0;
  return <ImmerseRow href="/dashboard/phrases" glyph="札" title="Phrase cards" body={due ? `${due} ready to review` : "Hear it, grab it, say it"} />;
}
