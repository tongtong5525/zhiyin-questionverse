import type { Metadata } from "next";
import { TreaTimeMachineStage } from "@/app/components/deep-journey/trea-time-machine-stage";
import { QuestionIdentityError } from "@/app/components/question-identity-error";
import { readSearchParam } from "@/lib/question-identity";
import { resolveQuestionPageContext } from "@/lib/question-page-context";

export const instant = false;

type TimeMachinePageProps = {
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
}: TimeMachinePageProps): Promise<Metadata> {
  const question = readQuestion((await searchParams).q);
  return {
    title: question ? `时光机｜${question}` : "时光机｜问题探索",
    description: "选择时间坐标，乘坐三维时光装置回到问题形成的历史现场。",
  };
}

export default async function TimeMachinePage({
  searchParams,
}: TimeMachinePageProps) {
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
    <TreaTimeMachineStage
      question={resolved.q}
      questionId={resolved.questionId}
    />
  );
}

