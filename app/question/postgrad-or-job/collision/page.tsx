import type { Metadata } from "next";
import { TreaStaticStage } from "@/app/components/deep-journey/trea-static-stage";
import { QuestionIdentityError } from "@/app/components/question-identity-error";
import { readSearchParam } from "@/lib/question-identity";
import { resolveQuestionPageContext } from "@/lib/question-page-context";

export const instant = false;

type CollisionPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    questionId?: string | string[];
  }>;
};

function readQuestion(value?: string | string[]) {
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

export async function generateMetadata({
  searchParams,
}: CollisionPageProps): Promise<Metadata> {
  const question = readQuestion((await searchParams).q);
  return {
    title: question ? `观点碰撞｜${question}` : "观点碰撞｜问题探索",
    description: "比较当前话题真实观点之间的共同点、分歧、证据和适用条件。",
  };
}

export default async function CollisionPage({ searchParams }: CollisionPageProps) {
  const params = await searchParams;
  const resolved = await resolveQuestionPageContext({
    q: readSearchParam(params.q),
    questionId: readSearchParam(params.questionId),
    createWhenNoId: Boolean(readSearchParam(params.q)),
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
  return (
    <TreaStaticStage
      stage="collision"
      question={resolved.q}
      questionId={resolved.questionId}
    />
  );
}

