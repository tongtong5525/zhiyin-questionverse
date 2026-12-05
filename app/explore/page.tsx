import { LiveSearchRoute } from "@/app/components/live-search-route";
import { QuestionIdentityError } from "@/app/components/question-identity-error";
import {
  normalizeQuestionText,
  readSearchParam,
} from "@/lib/question-identity";
import { resolveQuestionPageContext } from "@/lib/question-page-context";
import {
  getTopicQuestionById,
  type TopicExplorationOrientation,
} from "@/lib/topic-data";

export const instant = false;

type ExplorePageProps = {
  searchParams: Promise<{
    q?: string | string[];
    questionId?: string | string[];
    topic?: string | string[];
  }>;
};

export default async function ExplorePage({
  searchParams,
}: ExplorePageProps) {
  const params = await searchParams;
  const rawQ = readSearchParam(params.q);
  const rawQuestionId = readSearchParam(params.questionId);
  const rawTopicId = readSearchParam(params.topic);
  const resolved = await resolveQuestionPageContext({
    q: rawQ,
    questionId: rawQuestionId,
    createWhenNoId: Boolean(rawQ),
  });

  if (resolved.error) {
    return (
      <QuestionIdentityError
        code={resolved.error.code}
        message={resolved.error.message}
      />
    );
  }

  const catalogEntry = getTopicQuestionById(rawTopicId);
  const orientation =
    catalogEntry &&
    normalizeQuestionText(catalogEntry.question.title) ===
      normalizeQuestionText(resolved.q)
      ? ({
          topicId: catalogEntry.question.id,
          topicTitle: catalogEntry.topic.title,
          title: catalogEntry.question.title,
          description: catalogEntry.question.description,
          category: catalogEntry.question.category,
          kind: catalogEntry.question.kind,
          tags: catalogEntry.question.tags,
          explorationAngles: catalogEntry.question.explorationAngles,
        } satisfies TopicExplorationOrientation)
      : undefined;

  return (
    <LiveSearchRoute
      query={resolved.q}
      questionId={resolved.questionId}
      orientation={orientation}
    />
  );
}
