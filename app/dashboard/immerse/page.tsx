import { ImmerseCard, ImmerseRow } from "@/components/lingua/ImmerseCard";
import { Reveal } from "@/components/lingua/Reveal";
import { Card, Fan, JapaneseFace } from "@/components/phrases/Karuta";
import { getPhrase } from "@/lib/phrases";

export const metadata = { title: "Immerse · Lingua" };

const READING = [
  { href: "/dashboard/signs", glyph: "看", title: "Real signs", body: "Menus, stations and shop fronts" },
  { href: "/dashboard/reading/news", glyph: "報", title: "Easy news", body: "Short articles at your level" },
];

/** One card from each stage: the rarer the phrase, the more gold in the paper. */
const HAND = ["sumimasen", "yoroshiku-onegaishimasu", "komorebi", "ichigo-ichie"].flatMap((id) => getPhrase(id) ?? []);

/** Where learners go to use Japanese rather than study it: hear it, say it, read it. */
export default function ImmersePage() {
  return (
    <div className="px-5 pt-12 pb-4">
      <Reveal className="mb-7">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">Immerse</p>
        <h1 className="mt-1 font-display text-4xl leading-tight text-balance">
          {["Hear it,", "say it,", "live in it."].map((part) => (
            <span key={part} className="inline-block whitespace-pre">
              {part}{" "}
            </span>
          ))}
        </h1>
      </Reveal>

      <Reveal order={2} className="mb-9">
        <ImmerseCard
          href="/dashboard/phrases"
          tone="paper"
          eyebrow="Phrase cards"
          title="Phrases people really say"
          body="Hear one, grab its card, say it back. From the everyday to the rare."
          cta="Open your cards"
          art={<Fan width={96} className="mb-3" cards={HAND.map((p) => <Card key={p.id} front={<JapaneseFace phrase={p} />} />)} />}
        />
      </Reveal>

      <Reveal order={3}>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">Read real Japanese</h2>
        <ul className="space-y-3">
          {READING.map((r) => (
            <li key={r.href}>
              <ImmerseRow {...r} />
            </li>
          ))}
        </ul>
      </Reveal>
    </div>
  );
}
