import { notFound } from "next/navigation";
import LessonLoop from "@/components/lingua/LessonLoop";
import { getModule } from "@/lib/lingua/mock";

export default async function LessonPage({ params }: { params: Promise<{ moduleId: string }> }) {
  const { moduleId } = await params;
  const mod = getModule(moduleId);
  if (!mod || mod.locked) notFound();
  return <LessonLoop module={mod} />;
}
