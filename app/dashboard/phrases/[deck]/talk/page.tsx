import { notFound } from "next/navigation";
import Talk from "@/components/phrases/Talk";
import { getDeck } from "@/lib/phrases";

export const metadata = { title: "Conversation · Lingua" };

export default async function TalkPage({ params }: { params: Promise<{ deck: string }> }) {
  const { deck } = await params;
  if (!getDeck(deck)) notFound();
  return <Talk deckId={deck} />;
}
