import type { Metadata } from "next";
import { MagicGardenStage } from "@/app/components/magic-garden-stage";
import {
  isQuestionId,
  readQuestionNavigationContext,
  readSearchParam,
} from "@/lib/question-identity";

export const instant = false;

type GardenPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    questionId?: string | string[];
    completionId?: string | string[];
    mode?: string | string[];
  }>;
};

export async function generateMetadata({
  searchParams,
}: GardenPageProps): Promise<Metadata> {
  const question = readSearchParam((await searchParams).q)?.trim();
  return {
    title: question ? `魔法庭院｜${question}` : "魔法庭院｜知因",
    description:
      "每一次完整问题探索，都会在个人粒子橡树上凝结新的枝叶与星辰。",
  };
}

export default async function GardenPage({
  searchParams,
}: GardenPageProps) {
  const params = await searchParams;
  const { q, questionId } = readQuestionNavigationContext(params);
  const rawCompletionId = readSearchParam(params.completionId);
  const completionId = isQuestionId(rawCompletionId)
    ? rawCompletionId
    : undefined;
  const showCompletion =
    readSearchParam(params.mode) === "complete" && Boolean(completionId);

  return (
    <MagicGardenStage
      question={q}
      questionId={questionId}
      completionId={completionId}
      showCompletion={showCompletion}
    />
  );
}
