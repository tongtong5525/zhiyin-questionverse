import { LiveSearchExperience } from "./live-search-experience";
import type { TopicExplorationOrientation } from "@/lib/topic-data";

export function LiveSearchRoute({
  query,
  questionId,
  orientation,
}: {
  query?: string;
  questionId?: string;
  orientation?: TopicExplorationOrientation;
}) {
  return (
    <LiveSearchExperience
      key={`${query ?? ""}:${questionId ?? ""}`}
      initialQuery={query}
      initialQuestionId={questionId}
      orientation={orientation}
    />
  );
}
