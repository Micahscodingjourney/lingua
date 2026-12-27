import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DeckView from "@/components/phrases/DeckView";
import { getDeck } from "@/lib/phrases";

type Props = { params: Promise<{ deck: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { deck } = await params;
  return { title: `${getDeck(deck)?.title ?? "Your own cards"} · Lingua` };
}

/** `mine` is the learner's own saved phrases; anything else is a deck id. */
export default async function DeckPage({ params }: Props) {
  const { deck } = await params;
  if (deck !== "mine" && !getDeck(deck)) notFound();
  return <DeckView deckId={deck} />;
}
