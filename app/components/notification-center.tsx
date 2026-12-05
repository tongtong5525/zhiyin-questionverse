"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadFollows } from "@/lib/follow-client";
import type { ServerFollow } from "@/lib/follow-types";
import { appendJourneyQuestion } from "@/lib/journey-query";
import { question } from "@/lib/question-data";

function formatTime(value: string | null) {
  if (!value) return "尚未检查";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "时间未知";

  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function NotificationCenter() {
  const [follows, setFollows] = useState<ServerFollow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    loadFollows()
      .then((records) => {
        if (active) setFollows(records);
      })
      .catch(() => {
        if (active) setFollows([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updated = follows.filter((item) => item.status === "updated");
  const failed = follows.filter((item) => item.status === "check_failed");
  const quiet = follows.filter((item) => item.status === "up_to_date");

  return (
    <div className="notification-shell">
      <header className="notification-hero">
        <div>
          <div className="cosmic-kicker">
            <span>QUESTION SIGNALS</span>
            <i />
            <span>关注后续</span>
          </div>
          <h1>
            问题变化，
            <span>会在这里亮起。</span>
          </h1>
          <p>
            这里只显示你主动关注的后续。收藏和点赞不会产生消息，
            检查失败也不会被伪装成“没有变化”。
          </p>
        </div>
        <div className="notification-count">
          <strong>{loading ? "—" : updated.length}</strong>
          <span>条新进展</span>
        </div>
      </header>

      {loading && <div className="notification-loading">正在读取关注变化…</div>}

      {!loading && follows.length === 0 && (
        <div className="notification-empty">
          <span className="cosmic-overline">NO ACTIVE SIGNALS</span>
          <h2>还没有关注后续的问题</h2>
          <p>关注一个问题后，它出现新来源、新观点或检查失败时，会在这里提醒你。</p>
          <Link href="/">去探索一个问题</Link>
        </div>
      )}

      {!loading && follows.length > 0 && (
        <div className="notification-groups">
          {updated.length > 0 && (
            <section>
              <span className="cosmic-overline">NEW CHANGES</span>
              <h2>有新进展</h2>
              {updated.map((item) => (
                <Link
                  className="notification-item is-updated"
                  key={item.questionId}
                  href={
                    item.slug === question.slug
                      ? appendJourneyQuestion(
                          `/question/${item.slug}`,
                          item.title,
                          item.questionId,
                        )
                      : appendJourneyQuestion(
                          "/explore",
                          item.title,
                          item.questionId,
                        )
                  }
                >
                  <i />
                  <span>
                    <strong>{item.title}</strong>
                    <p>检查发现来源或内容发生变化。</p>
                    <small>{formatTime(item.lastCheckedAt)}</small>
                  </span>
                  <b>查看变化 ↗</b>
                </Link>
              ))}
            </section>
          )}

          {failed.length > 0 && (
            <section>
              <span className="cosmic-overline">CHECK FAILED</span>
              <h2>检查失败</h2>
              {failed.map((item) => (
                <div className="notification-item is-failed" key={item.questionId}>
                  <i />
                  <span>
                    <strong>{item.title}</strong>
                    <p>最近一次检查没有完成，这不代表没有新内容。</p>
                    <small>{formatTime(item.lastCheckedAt)}</small>
                  </span>
                  <Link href="/following">重新检查</Link>
                </div>
              ))}
            </section>
          )}

          {quiet.length > 0 && (
            <section>
              <span className="cosmic-overline">QUIET SIGNALS</span>
              <h2>暂无变化</h2>
              {quiet.map((item) => (
                <Link
                  className="notification-item"
                  key={item.questionId}
                  href={
                    item.slug === question.slug
                      ? appendJourneyQuestion(
                          `/question/${item.slug}`,
                          item.title,
                          item.questionId,
                        )
                      : appendJourneyQuestion(
                          "/explore",
                          item.title,
                          item.questionId,
                        )
                  }
                >
                  <i />
                  <span>
                    <strong>{item.title}</strong>
                    <p>最近一次检查成功，没有发现新的结构化变化。</p>
                    <small>{formatTime(item.lastCheckedAt)}</small>
                  </span>
                  <b>回到问题 ↗</b>
                </Link>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
