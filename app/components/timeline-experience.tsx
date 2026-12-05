"use client";

import Link from "next/link";
import { useState } from "react";
import { appendJourneyQuestion } from "@/lib/journey-query";

export type TimelineEntry = {
  id: string;
  status: "success" | "failed";
  result_count: number;
  error_code: string | null;
  retrieved_at: string;
};

function formatDate(value: string) {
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

export function TimelineExperience({
  question,
  entries,
}: {
  question: {
    slug: string | null;
    title: string;
    questionId?: string;
  };
  entries: TimelineEntry[];
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const active = entries[activeIndex];
  const hasQuestion =
    question.title !== "尚未选择问题" ||
    question.slug !== null ||
    Boolean(question.questionId);
  const questionHref = hasQuestion
    ? appendJourneyQuestion("/explore", question.title, question.questionId)
    : "/explore";

  return (
    <div className="page-shell timeline-shell">
      <nav className="breadcrumb" aria-label="面包屑">
        <Link href={questionHref}>当前问题</Link>
        <span>/</span>
        <span>观点时光机</span>
      </nav>

      <header className="timeline-hero">
        <div>
          <div className="cosmic-kicker">
            <span>TIME PORTAL</span>
            <i />
            <span>观点时光机</span>
          </div>
          <h1>
            问题没有停在
            <span>被提出的那一天。</span>
          </h1>
          <p>
            每一次成功或被记录的失败检索，都是一枚时间刻度。拨动刻度，
            查看那一刻保存下来的来源世界。
          </p>
        </div>
        <div
          className={`timeline-clock ${
            active?.status === "failed" ? "is-failed" : ""
          }`}
          aria-hidden="true"
        >
          <span />
          <i />
          <strong>{String(entries.length).padStart(2, "0")}</strong>
          <small>RECORDED MOMENTS</small>
        </div>
      </header>

      <section className="timeline-room interactive">
        <div className="timeline-room-title">
          <span className="cosmic-overline">LIVE SNAPSHOT ARCHIVE</span>
          <h2>{question.title}</h2>
        </div>

        {entries.length === 0 ? (
          <div className="timeline-empty">
            <h3>
              {hasQuestion
                ? "这个问题还没有保存过快照"
                : "时间轴还没有可显示的当前问题"}
            </h3>
            <p>
              {hasQuestion
                ? `“${question.title}”尚未形成已保存的历史检查记录。这里不会借用其他问题的快照。`
                : "从当前问题进入，关注并完成一次检查后，第一枚时间刻度才会出现。"}
            </p>
            <Link className="cosmic-button cosmic-button-ghost" href="/explore">
              选择一个当前问题
            </Link>
          </div>
        ) : (
          <>
            <div className="time-switcher">
              <span className="time-switcher-line" />
              {entries.map((entry, index) => (
                <button
                  className={`time-stop ${
                    index === activeIndex ? "is-active" : ""
                  }`}
                  type="button"
                  key={entry.id}
                  onClick={() => setActiveIndex(index)}
                  aria-pressed={index === activeIndex}
                >
                  <span className="time-stop-card">
                    <strong>{formatDate(entry.retrieved_at).slice(0, 10)}</strong>
                    <small>
                      {entry.status === "success"
                        ? `${entry.result_count} 条来源`
                        : `失败 · ${entry.error_code ?? "UNKNOWN"}`}
                    </small>
                  </span>
                  <i />
                </button>
              ))}
            </div>

            <article className="active-time-detail" key={active.id}>
              <span className="active-time-index">
                {String(activeIndex + 1).padStart(2, "0")}
              </span>
              <div>
                <time>{formatDate(active.retrieved_at)}</time>
                <h3>
                  {active.status === "success"
                    ? "这次检索留下了一份可核对的来源快照"
                    : "这次检查失败，失败被如实保存"}
                </h3>
                <p>
                  {active.status === "success"
                    ? `知乎搜索返回 ${active.result_count} 条内容。点击进入报告，可以查看当时保存的来源与比较状态。`
                    : `错误代码：${active.error_code ?? "UNKNOWN"}。失败不会被伪装成“没有变化”。`}
                </p>
              </div>
              <Link
                href={appendJourneyQuestion(
                  `/report/snapshot/${active.id}`,
                  question.title,
                  question.questionId,
                )}
              >
                打开这一刻
                <svg viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M3 9h12M10 4l5 5-5 5" />
                </svg>
              </Link>
            </article>
          </>
        )}
      </section>

      <footer className="timeline-footer">
        <Link className="cosmic-button cosmic-button-primary" href="/">
          返回任意门大厅
        </Link>
        <Link
          className="cosmic-button cosmic-button-ghost"
          href={questionHref}
        >
          回到问题世界
        </Link>
      </footer>
    </div>
  );
}
