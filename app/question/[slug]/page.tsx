import { notFound, redirect } from "next/navigation";
import { QuestionTreeExperience } from "@/app/components/question-tree-experience";
import { QuestionIdentityError } from "@/app/components/question-identity-error";
import { appendJourneyQuestion } from "@/lib/journey-query";
import {
  readQuestionNavigationContext,
  readSearchParam,
} from "@/lib/question-identity";
import { resolveQuestionPageContext } from "@/lib/question-page-context";
import { question } from "@/lib/question-data";

export const instant = false;

export default async function QuestionPage(
  props: PageProps<"/question/[slug]">,
) {
  const { slug } = await props.params;
  const searchParams = await props.searchParams;
  const requestedQ = readSearchParam(searchParams.q);
  const requestedQuestionId = readSearchParam(searchParams.questionId);
  if (slug !== question.slug) {
    notFound();
  }

  const resolved = await resolveQuestionPageContext({
    q: requestedQ,
    questionId: requestedQuestionId,
    slug,
    expectedSlug: slug,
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
        message="这个精编问题入口缺少可验证的问题身份，请从主题页重新进入。"
      />
    );
  }
  if (resolved.questionId && resolved.q) {
    const canonical = appendJourneyQuestion(
      `/question/${slug}`,
      resolved.q,
      resolved.questionId,
    );
    const currentContext = readQuestionNavigationContext(searchParams);
    const current = appendJourneyQuestion(
      `/question/${slug}`,
      currentContext.q,
      currentContext.questionId,
    );
    if (canonical !== current) redirect(canonical);
  }

  return (
    <main className="question-tree-page">
      <div className="page-shell">
        <QuestionTreeExperience
          questionId={resolved.questionId}
          questionText={resolved.q}
        />
      </div>
    </main>
  );
}
