import SignQuiz from "@/components/lingua/SignQuiz";
import { getSignQuestions } from "@/lib/lingua/mock";

export const dynamic = "force-dynamic"; // reshuffle choices on every visit

export default function SignsPage() {
  // Built on the server and passed down, so shuffled choices match on hydration.
  return <SignQuiz questions={getSignQuestions()} />;
}
