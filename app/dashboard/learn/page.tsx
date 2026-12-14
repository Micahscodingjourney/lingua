import LearningPath from "@/components/lingua/LearningPath";
import { STAGES } from "@/lib/lingua/mock";
import { Reveal } from "@/components/lingua/Reveal";

export const metadata = { title: "Learning path · Lingua" };

export default function LearnPage() {
  return (
    <div className="pt-12">
      <header className="px-5 pb-6">
        <Reveal>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">Learning path</p>
          <h1 className="mt-1 font-display text-4xl leading-tight">Write it, then find it in the wild.</h1>
        </Reveal>
      </header>
      <LearningPath stages={STAGES} />
    </div>
  );
}
