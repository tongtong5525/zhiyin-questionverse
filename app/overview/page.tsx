import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ViewpointOverviewStage } from "@/app/components/deep-journey/viewpoint-overview-stage";
import { QuestionIdentityError } from "@/app/components/question-identity-error";
import { appendJourneyQuestion } from "@/lib/journey-query";
import { readSearchParam } from "@/lib/question-identity";
import { resolveQuestionPageContext } from "@/lib/question-page-context";

export const instant = false;

type OverviewPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    questionId?: string | string[];
  }>;
};

export async function generateMetadata({
  searchParams,
}: OverviewPageProps): Promise<Metadata> {
  const question = readSearchParam((await searchParams).q);
  return {
    title: question ? `观点速览｜${question}` : "观点速览｜问题探索",
    description:
      "先核对当前问题的真实来源、讨论焦点和核验限制，再进入时间与观点探索。",
  };
}

export default async function OverviewPage({
  searchParams,
}: OverviewPageProps) {
  const params = await searchParams;
  const resolved = await resolveQuestionPageContext({
    q: readSearchParam(params.q),
    questionId: readSearchParam(params.questionId),
    createWhenNoId: false,
  });

  if (resolved.error) {
    return (
      <QuestionIdentityError
        code={resolved.error.code}
        message={resolved.error.message}
      />
    );
  }
  if (!resolved.q || !resolved.questionId) {
    return (
      <QuestionIdentityError
        code="QUESTION_ID_REQUIRED"
        message="当前阶段缺少问题身份，请从搜索结果重新进入。"
      />
    );
  }
  const canonical = appendJourneyQuestion(
    "/overview",
    resolved.q,
    resolved.questionId,
  );
  const current = appendJourneyQuestion(
    "/overview",
    readSearchParam(params.q),
    readSearchParam(params.questionId),
  );
  if (canonical !== current) {
    redirect(canonical);
  }

  return (
    <ViewpointOverviewStage
      question={resolved.q}
      questionId={resolved.questionId}
    />
  );
}
