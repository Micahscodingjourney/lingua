import { ImmerseCard, ImmerseRow } from "@/components/lingua/ImmerseCard";
import { Reveal } from "@/components/lingua/Reveal";
import { Trailer } from "@/components/lingua/watch/Trailer";

export const metadata = { title: "Immerse · Lingua" };

const READING = [
  { href: "/dashboard/signs", glyph: "看", title: "Real signs", body: "Menus, stations and shop fronts" },
  { href: "/dashboard/reading/news", glyph: "報", title: "Easy news", body: "Short articles at your level" },
];

/** Where learners go to use Japanese rather than study it: hear it, say it, read it. */
export default function ImmersePage() {
  return (
    <div className="px-5 pt-12 pb-4">
      <Reveal className="mb-7">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">Immerse</p>
        <h1 className="mt-1 font-display text-4xl leading-tight">Hear it, say it, live in it.</h1>
      </Reveal>

      {/* Big cards for the hearing and speaking modes go here, one <Reveal> each. */}
      <Reveal order={1} className="mb-5">
        <ImmerseCard
          href="/dashboard/watch"
          eyebrow="Night cinema"
          title="Watch in Japanese"
          body="Bring any YouTube video. New words come in English first, then it's your turn to say them."
          cta="Pick a film"
          art={
            <div className="relative -mx-5 -mt-5 mb-5 overflow-hidden bg-night">
              <div className="night-sky absolute inset-0" />
              <Trailer className="relative pt-3" />
            </div>
          }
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
