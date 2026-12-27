import { notFound } from "next/navigation";
import LearnRound from "@/components/phrases/LearnRound";
import { getDeck } from "@/lib/phrases";

export const metadata = { title: "Learn phrases · Lingua" };

export default async function LearnPage({ params }: { params: Promise<{ deck: string }> }) {
  const { deck } = await params;
  if (deck !== "mine" && !getDeck(deck)) notFound();
  return <LearnRound deckId={deck} />;
}
