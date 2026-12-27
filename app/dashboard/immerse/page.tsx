import { ImmerseRow } from "@/components/lingua/ImmerseCard";
import { Reveal } from "@/components/lingua/Reveal";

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
