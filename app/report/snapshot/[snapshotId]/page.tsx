import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { appendJourneyQuestion } from "@/lib/journey-query";
import { getSnapshotReport } from "@/lib/report-data";

function formatReportTime(value: string | null) {
  if (!value) {
    return "首次基线";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "时间未知";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

async function SnapshotReportContent({
  params,
}: {
  params: Promise<{ snapshotId: string }>;
}) {
  const { snapshotId } = await params;
  const report = await getSnapshotReport(snapshotId);

  if (!report) {
    notFound();
  }

  const isFailed = report.snapshot.status === "failed";
  const isBaseline = !report.previousRetrievedAt && !isFailed;
  const hasChanges =
    report.addedSources.length > 0 ||
    report.changedSourceCount > 0 ||
    report.removedSourceCount > 0;
  const questionHref = appendJourneyQuestion(
    report.question.slug === "ai-teacher"
      ? "/exhibition/ai-teacher"
      : "/explore",
    report.question.title,
    report.question.id,
  );

  return (
    <div className="page-shell report-shell">
      <nav className="breadcrumb" aria-label="面包屑">
        <Link href="/following">我的关注</Link>
        <span>/</span>
        <span>真实快照报告</span>
      </nav>

      <header className="report-hero">
        <div className="report-index">
          <span>REAL SNAPSHOT</span>
          <strong>{report.snapshot.id.slice(0, 2)}</strong>
        </div>
        <div>
          <span className="report-date">
            {formatReportTime(report.previousRetrievedAt)} →{" "}
            {formatReportTime(report.snapshot.retrievedAt)}
          </span>
          <h1>
            {isFailed
              ? "这次检查没有完成。"
              : isBaseline
                ? "第一份基线快照已经建立。"
                : hasChanges
                  ? "问题周围出现了新的来源。"
                  : "两份成功快照之间，来源结构暂时没有变化。"}
          </h1>
          <p>
            关于“{report.question.title}”的服务端快照报告。数据读取自
            Supabase，失败、基线与“成功但无变化”使用不同状态。
          </p>
        </div>
      </header>

      <div className="report-summary-grid">
        <div>
          <span>本次来源</span>
          <strong>{String(report.snapshot.resultCount).padStart(2, "0")}</strong>
          <p>当前快照关联的知乎内容</p>
        </div>
        <div>
          <span>新增来源</span>
          <strong>{String(report.addedSources.length).padStart(2, "0")}</strong>
          <p>上一份成功快照中没有出现</p>
        </div>
        <div>
          <span>内容变化 / 移除</span>
          <strong>
            {String(report.changedSourceCount).padStart(2, "0")} /{" "}
            {String(report.removedSourceCount).padStart(2, "0")}
          </strong>
          <p>按来源指纹与快照成员关系比较</p>
        </div>
        <div className="report-state-card">
          <span>本次状态</span>
          <strong>
            <i className={isFailed ? "is-failed" : undefined} />
            {isFailed
              ? `失败 · ${report.snapshot.errorCode ?? "UNKNOWN"}`
              : isBaseline
                ? "成功 · 基线快照"
                : "成功 · 已比较"}
          </strong>
        </div>
      </div>

      <div className="report-body">
        <article className="report-timeline">
          <div className="report-section-title">
            <span className="section-kicker">SNAPSHOT DIFF</span>
            <h2>
              {isFailed
                ? "失败不会被显示成“没有变化”"
                : isBaseline
                  ? "先保存今天看见的真实来源"
                  : hasChanges
                    ? "变化来自可回到原文核对的来源"
                    : "没有发现新增、移除或内容指纹变化"}
            </h2>
          </div>

          <div className="timeline-rail">
            <section>
              <span className="timeline-dot" />
              <div className="timeline-time">
                {formatReportTime(report.snapshot.retrievedAt)}
              </div>
              <div className="timeline-card">
                <span>RETRIEVAL</span>
                <h3>
                  {isFailed
                    ? "知乎检索失败"
                    : `知乎搜索返回 ${report.snapshot.resultCount} 条内容`}
                </h3>
                <p>
                  {isFailed
                    ? report.snapshot.errorMessage ||
                      "检索过程发生错误，失败状态已经持久化。"
                    : "来源标题、作者、链接、摘要与赞同数已写入当前快照。"}
                </p>
              </div>
            </section>

            <section>
              <span className="timeline-dot is-new" />
              <div className="timeline-time">
                {formatReportTime(report.previousRetrievedAt)}
              </div>
              <div className="timeline-card is-highlighted">
                <span>COMPARISON</span>
                <h3>
                  {isFailed
                    ? "没有伪造比较结果"
                    : isBaseline
                      ? "这是比较的起点"
                      : hasChanges
                        ? "发现需要回到原文确认的变化"
                        : "结构与上一份成功快照一致"}
                </h3>
                {report.addedSources.length > 0 ? (
                  <div className="report-added-list">
                    {report.addedSources.slice(0, 5).map((source) => (
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noreferrer"
                        key={source.id}
                      >
                        <strong>{source.title}</strong>
                        <span>{source.author} · 新增来源 ↗</span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p>
                    {isFailed
                      ? "接口失败与无变化被分开记录，下一份成功快照仍会与此前成功基线比较。"
                      : isBaseline
                        ? "下一份成功快照会与这份基线比较，判断新增、移除和内容变化。"
                        : "本次没有发现新的来源成员或内容指纹变化。"}
                  </p>
                )}
              </div>
            </section>
          </div>
        </article>

        <aside className="report-source-panel">
          <span className="section-kicker">CURRENT SOURCES</span>
          <h2>当前来源</h2>
          <p>点击任意来源可回到知乎原文。摘要不是完整正文。</p>
          <div className="report-source-list">
            {report.sources.slice(0, 7).map((source, index) => (
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                key={source.id}
              >
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <strong>{source.title}</strong>
                  <small>
                    {source.author} · {source.vote_up_count} 赞同
                  </small>
                </div>
                <span>↗</span>
              </a>
            ))}
          </div>
          <div className="state-legend">
            <h3>快照状态规则</h3>
            <div>
              <i className="state-success" />
              成功且没有变化
            </div>
            <div>
              <i className="state-update" />
              成功且发现变化
            </div>
            <div>
              <i className="state-error" />
              检索失败，不当作无变化
            </div>
          </div>
        </aside>
      </div>

      <footer className="report-footer">
        <p>
          <strong>快照编号：</strong>
          {report.snapshot.id}
        </p>
        <div>
          <Link className="button button-ghost" href="/following">
            返回我的关注
          </Link>
          <Link
            className="button button-primary"
            href={questionHref}
          >
            回到问题展厅
          </Link>
        </div>
      </footer>
    </div>
  );
}

export default function SnapshotReportPage(
  props: PageProps<"/report/snapshot/[snapshotId]">,
) {
  return (
    <main className="report-page">
      <Suspense
        fallback={
          <div className="page-shell report-shell">
            <div className="loading-line short" />
            <div className="loading-line title" />
            <div className="following-skeleton" />
          </div>
        }
      >
        <SnapshotReportContent params={props.params} />
      </Suspense>
    </main>
  );
}
