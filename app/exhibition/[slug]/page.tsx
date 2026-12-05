import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ExhibitionExperience } from "@/app/components/exhibition-experience";
import { FavoriteButton } from "@/app/components/favorite-button";
import { QuestionIdentityError } from "@/app/components/question-identity-error";
import { SourceLedger } from "@/app/components/source-ledger";
import { appendJourneyQuestion } from "@/lib/journey-query";
import {
  readQuestionNavigationContext,
  readSearchParam,
} from "@/lib/question-identity";
import { resolveQuestionPageContext } from "@/lib/question-page-context";
import { question } from "@/lib/question-data";

export const instant = false;

export function generateStaticParams() {
  return [{ slug: question.slug }];
}

export default async function ExhibitionPage(
  props: PageProps<"/exhibition/[slug]">,
) {
  const { slug } = await props.params;
  const searchParams = await props.searchParams;

  if (slug !== question.slug) {
    notFound();
  }
  const requestedQ = readSearchParam(searchParams.q);
  const requestedQuestionId = readSearchParam(searchParams.questionId);
  if (!requestedQ && !requestedQuestionId) {
    return (
      <QuestionIdentityError
        code="QUESTION_ID_REQUIRED"
        message="展厅入口缺少当前问题身份，请从搜索结果、关注记录或主题页重新进入。"
      />
    );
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
        message="展厅入口没有解析出可验证的问题身份，请从搜索结果重新进入。"
      />
    );
  }
  const requestedQuestion = resolved.q;
  const questionId = resolved.questionId;
  if (questionId) {
    const canonical = appendJourneyQuestion(
      `/exhibition/${slug}`,
      requestedQuestion,
      questionId,
    );
    const currentContext = readQuestionNavigationContext(searchParams);
    const current = appendJourneyQuestion(
      `/exhibition/${slug}`,
      currentContext.q,
      currentContext.questionId,
    );
    if (canonical !== current) redirect(canonical);
  }

  return (
    <main className="exhibition-page">
      <div className="page-shell">
        <nav className="breadcrumb" aria-label="面包屑">
          <Link href="/">探索广场</Link>
          <span>/</span>
          <span>{question.category}</span>
        </nav>

        <header className="exhibition-hero">
          <div className="exhibition-hero-main">
            <div className="exhibition-eyebrow">
              <span>{question.eyebrow}</span>
              <i />
              <span>开放探索中</span>
            </div>
            <h1>{question.title}</h1>
            <p>{question.description}</p>
            <div className="hero-meta-row">
              <div>
                <span>类别</span>
                <strong>{question.category}</strong>
              </div>
              <div>
                <span>最近检索</span>
                <strong>{question.lastVerified}</strong>
              </div>
              <div>
                <span>展厅内容</span>
                <strong>
                  {question.viewCount} 个观点 · {question.sourceCount} 条真实来源
                </strong>
              </div>
            </div>
          </div>

          <aside className="curator-note">
            <span className="curator-label">策展引言</span>
            <p>{question.editorial}</p>
            <div className="curator-actions">
              <FavoriteButton
                questionSlug={question.slug}
                questionId={questionId}
              />
              <Link
                className="report-link"
                href={appendJourneyQuestion(
                  "/timeline",
                  requestedQuestion,
                  questionId,
                )}
              >
                观点时光机
                <span>↗</span>
              </Link>
            </div>
          </aside>
        </header>

        <div className="demo-disclosure">
          <span className="demo-disclosure-icon">D</span>
          <p>
            <strong>真实来源已接入，观点仍为策展归纳。</strong>
            每个展签均绑定具体知乎回答；摘要经过压缩，不会替代原回答，也不把赞同数当作平台整体立场。
          </p>
          <span className="snapshot-badge">{question.demoSnapshot}</span>
        </div>

        <ExhibitionExperience
          questionText={requestedQuestion}
          questionId={questionId}
        />

        <SourceLedger />

        <footer className="exhibition-end">
          <span className="section-kicker">END OF THIS WALK</span>
          <h2>不是找到一个答案，<br />而是看清答案之间的空间。</h2>
          <div>
            <FavoriteButton
              questionSlug={question.slug}
              questionId={questionId}
            />
            <Link className="button button-primary" href="/following">
              去看看我的关注
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M4 10h11M11 6l4 4-4 4" />
              </svg>
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
