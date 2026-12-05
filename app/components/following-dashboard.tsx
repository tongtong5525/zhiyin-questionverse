"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  checkFollow,
  loadFollows,
} from "@/lib/follow-client";
import {
  FOLLOW_CHANGE_EVENT,
  type FollowStatus,
  type ServerFollow,
} from "@/lib/follow-types";
import { appendJourneyQuestion } from "@/lib/journey-query";

function formatFollowTime(value: string | null) {
  if (!value) {
    return "等待首次检查";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "时间未知";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

const statusLabels: Record<FollowStatus, string> = {
  up_to_date: "暂无新增变化",
  updated: "发现新变化",
  check_failed: "上次检查失败",
};

export function FollowingDashboard() {
  const [records, setRecords] = useState<ServerFollow[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [checkingSlug, setCheckingSlug] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function sync() {
      try {
        const follows = await loadFollows();
        if (active) {
          setRecords(follows);
          setLoadError("");
        }
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof Error ? error.message : "暂时无法读取关注列表。",
          );
        }
      } finally {
        if (active) {
          setHydrated(true);
        }
      }
    }

    sync();
    window.addEventListener(FOLLOW_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);

    return () => {
      active = false;
      window.removeEventListener(FOLLOW_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [reloadKey]);

  async function checkForUpdates(record: ServerFollow) {
    setCheckingSlug(record.slug);
    setNotice("");
    try {
      const result = await checkFollow(record.slug, record.questionId);
      setRecords(result.follows);

      if (result.lastCheck?.status === "check_failed") {
        setNotice(
          `检查失败：${result.lastCheck.errorCode ?? "UNKNOWN"}。失败记录已保存，没有被误报为“无变化”。`,
        );
      } else if (result.lastCheck?.status === "updated") {
        setNotice(
          `检查完成：新增 ${result.lastCheck.newSourceCount} 条来源，内容变化 ${result.lastCheck.changedSourceCount} 条，移除 ${result.lastCheck.removedSourceCount} 条。`,
        );
      } else {
        setNotice("检查完成：成功生成新快照，没有发现新增来源。");
      }
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "检查失败，请稍后重试。",
      );
    } finally {
      setCheckingSlug(null);
    }
  }

  return (
    <div className="following-content">
      <div className="following-toolbar">
        <span className="following-count">
          {hydrated ? records.length : "—"} 个正在关注的问题
        </span>
      </div>

      {!hydrated && <div className="following-skeleton" />}

      {hydrated && loadError && (
        <section className="following-error" role="alert">
          <span className="section-kicker">DATABASE UNAVAILABLE</span>
          <h2>暂时读不到服务端关注</h2>
          <p>{loadError}</p>
          <button
            className="button button-primary"
            type="button"
            onClick={() => {
              setHydrated(false);
              setReloadKey((current) => current + 1);
            }}
          >
            重新连接
          </button>
        </section>
      )}

      {hydrated && !loadError && records.length === 0 && (
        <section className="empty-following">
          <div className="empty-orbit" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <span className="section-kicker">YOUR OBSERVATION ROOM</span>
          <h2>先收藏一个值得继续追问的问题</h2>
          <p>
            关注后，这里不会变成普通的收藏夹。它会记录你何时开始观察、最近一次检查，以及问题有没有长出新的观点。
          </p>
          <Link className="button button-primary" href="/topic/education-growth">
            从教育开始
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M4 10h11M11 6l4 4-4 4" />
            </svg>
          </Link>
        </section>
      )}

      {hydrated && !loadError && records.length > 0 && (
        <div className="follow-list">
          {records.map((record) => (
            <article className="follow-card" key={record.questionId}>
              <div className="follow-card-main">
                <div className="follow-card-topline">
                  <span className="status-pill status-live">
                    <i />
                    正在观察
                  </span>
                  <span className="snapshot-id">
                    {record.snapshotId ?? "等待首次快照"}
                  </span>
                </div>
                <Link
                  className="follow-question"
                  href={
                    record.slug === "ai-teacher"
                      ? appendJourneyQuestion(
                          "/exhibition/ai-teacher",
                          record.title,
                          record.questionId,
                        )
                      : appendJourneyQuestion(
                          "/explore",
                          record.title,
                          record.questionId,
                        )
                  }
                >
                  {record.title}
                </Link>
                <p>{record.summary}</p>
                <div className="follow-metrics">
                  <div>
                    <span>开始观察</span>
                    <strong>{formatFollowTime(record.followedAt)}</strong>
                  </div>
                  <div>
                    <span>最近检查</span>
                    <strong>{formatFollowTime(record.lastCheckedAt)}</strong>
                  </div>
                  <div>
                    <span>当前状态</span>
                    <strong
                      className={
                        record.status === "check_failed"
                          ? "status-error"
                          : "status-ok"
                      }
                    >
                      {statusLabels[record.status]}
                    </strong>
                  </div>
                </div>
              </div>

              <aside className="follow-card-side">
                <span className="section-kicker">LATEST SNAPSHOT</span>
                <strong>
                  {record.snapshotId ? "最新快照已保存" : "还没有快照"}
                </strong>
                <p>
                  {record.snapshotId
                    ? "打开报告，查看当前来源和与上一份成功快照的差异。"
                    : "点击检查更新后，会真实检索知乎并保存第一份快照。"}
                </p>
                {record.snapshotId && (
                  <Link
                    className="button button-ghost"
                    href={appendJourneyQuestion(
                      `/report/snapshot/${record.snapshotId}`,
                      record.title,
                      record.questionId,
                    )}
                  >
                    打开报告
                  </Link>
                )}
                <button
                  className="check-button"
                  type="button"
                  disabled={checkingSlug === record.slug}
                  onClick={() => checkForUpdates(record)}
                >
                  {checkingSlug === record.slug
                    ? "正在检查…"
                    : "检查是否有更新"}
                </button>
              </aside>
            </article>
          ))}
        </div>
      )}

      {notice && (
        <div className="check-notice" role="status">
          <span className="check-notice-icon">i</span>
          {notice}
        </div>
      )}

      <section className="following-method">
        <div>
          <span className="section-kicker">HOW IT GROWS</span>
          <h2>这里记录的是“变化”，不是“热度”</h2>
        </div>
        <div className="method-steps">
          <div>
            <span>01</span>
            <strong>保存快照</strong>
            <p>记录当前来源、观点和关系。</p>
          </div>
          <div>
            <span>02</span>
            <strong>检查差异</strong>
            <p>比较新增来源与新的争议方向。</p>
          </div>
          <div>
            <span>03</span>
            <strong>回到现场</strong>
            <p>每个变化都能回到原始讨论核对。</p>
          </div>
        </div>
      </section>
    </div>
  );
}
