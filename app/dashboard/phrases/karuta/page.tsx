import KarutaRound from "@/components/phrases/KarutaRound";
import { getDeck } from "@/lib/phrases";

export const metadata = { title: "Karuta · Lingua" };

/** `?deck=` keeps the game to one deck. */
export default async function KarutaPage({ searchParams }: { searchParams: Promise<{ deck?: string }> }) {
  const { deck } = await searchParams;
  return <KarutaRound deckId={deck === "mine" || (deck && getDeck(deck)) ? deck : undefined} />;
}
