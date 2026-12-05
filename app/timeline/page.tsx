import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  TimelineExperience,
  type TimelineEntry,
} from "@/app/components/timeline-experience";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { appendJourneyQuestion } from "@/lib/journey-query";
import {
  normalizeQuestionText,
  readSearchParam,
} from "@/lib/question-identity";
import { QuestionIdentityError } from "@/app/components/question-identity-error";
import { resolveQuestionPageContext } from "@/lib/question-page-context";

type TimelinePageProps = {
  searchParams: Promise<{
    q?: string | string[];
    questionId?: string | string[];
  }>;
};

async function TimelineContent({
  q,
  questionId,
}: {
  q?: string;
  questionId?: string;
}) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error("Supabase 服务端配置不可用。");
  }

  const resolved = await resolveQuestionPageContext({
    q,
    questionId,
    createWhenNoId: false,
  });
  if (resolved.error) {
    return (
      <QuestionIdentityError
        embedded
        code={resolved.error.code}
        message={resolved.error.message}
      />
    );
  }
  const question = resolved.question;

  if (!question) {
    return (
      <TimelineExperience
        question={{
          title: q ?? "尚未选择问题",
          slug: null,
          questionId,
        }}
        entries={[]}
      />
    );
  }

  const canonical = appendJourneyQuestion(
    "/timeline",
    question.title,
    question.id,
  );
  const current = appendJourneyQuestion(
    "/timeline",
    q,
    questionId,
  );
  if (canonical !== current) {
    redirect(canonical);
  }

  const { data: snapshots, error: snapshotsError } = await supabase
    .from("snapshots")
    .select("id,status,result_count,error_code,retrieved_at")
    .eq("question_id", question.id)
    .order("retrieved_at", { ascending: false })
    .limit(18);

  if (snapshotsError) {
    throw new Error("无法读取快照时间线。");
  }

  return (
    <TimelineExperience
      question={{
        slug: question.slug,
        title: question.title,
        questionId: question.id,
      }}
      entries={(snapshots ?? []) as TimelineEntry[]}
    />
  );
}

async function TimelineRequest({
  searchParams,
}: TimelinePageProps) {
  const params = await searchParams;
  const q = normalizeQuestionText(readSearchParam(params.q)) || undefined;
  const questionId = readSearchParam(params.questionId);

  return (
    <TimelineContent q={q} questionId={questionId} />
  );
}

export default function TimelinePage({ searchParams }: TimelinePageProps) {
  return (
    <main className="timeline-page">
      <Suspense
        fallback={
          <div className="page-shell timeline-shell">
            <div className="loading-line short" />
            <div className="loading-line title" />
          </div>
        }
      >
        <TimelineRequest searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
