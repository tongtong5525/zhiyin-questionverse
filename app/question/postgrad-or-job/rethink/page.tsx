import type { Metadata } from "next";
import { TreaStaticStage } from "@/app/components/deep-journey/trea-static-stage";
import { QuestionIdentityError } from "@/app/components/question-identity-error";
import { readSearchParam } from "@/lib/question-identity";
import { resolveQuestionPageContext } from "@/lib/question-page-context";

export const instant = false;

type RethinkPageProps = {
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
}: RethinkPageProps): Promise<Metadata> {
  const question = readQuestion((await searchParams).q);
  return {
    title: question ? `重新认识｜${question}` : "重新认识｜问题探索",
    description: "把本次话题的真实观点、成因、证据与未解问题重新组成知识星座。",
  };
}

export default async function RethinkPage({ searchParams }: RethinkPageProps) {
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
      stage="rethink"
      question={resolved.q}
      questionId={resolved.questionId}
    />
  );
}

