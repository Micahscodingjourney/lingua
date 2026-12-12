import ReviewSession from "@/components/lingua/ReviewSession";
import { getReviewQueue } from "@/lib/lingua/mock";

export const dynamic = "force-dynamic";

export default function ReviewPage() {
  // TODO(srs): load due cards from the backend and pass onRate to record each outcome.
  return <ReviewSession queue={getReviewQueue()} />;
}
