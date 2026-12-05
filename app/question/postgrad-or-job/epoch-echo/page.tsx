import type { Metadata } from "next";
import { TraeEpochShell } from "@/app/components/deep-journey/trae-epoch-shell";
import { QuestionIdentityError } from "@/app/components/question-identity-error";
import { readSearchParam } from "@/lib/question-identity";
import { resolveQuestionPageContext } from "@/lib/question-page-context";

export const instant = false;

type EpochEchoPageProps = {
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
}: EpochEchoPageProps): Promise<Metadata> {
  const question = readQuestion((await searchParams).q);
  return {
    title: question ? `时代回声｜${question}` : "时代回声｜问题探索",
    description: "沿时间隧道观察来源出现的时间与讨论重心如何变化。",
  };
}

export default async function EpochEchoPage({
  searchParams,
}: EpochEchoPageProps) {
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
    <TraeEpochShell
      question={resolved.q}
      questionId={resolved.questionId}
    />
  );
}

