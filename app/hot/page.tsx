"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  HOT_CATEGORIES,
  type HotCategoryId,
  type HotTopic,
  type HotTopicsResponse,
} from "@/lib/hot-types";

type HotState =
  | { status: "loading" }
  | {
      status: "success";
      topics: HotTopic[];
      retrievedAt: string;
      cached: boolean;
      source: "live" | "cache" | "fallback";
      degraded: boolean;
      warning?: {
        code: string;
        message: string;
      };
    }
  | { status: "error"; message: string };

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "刚刚";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default function HotPage() {
  const [state, setState] = useState<HotState>({ status: "loading" });
  const [category, setCategory] = useState<HotCategoryId | "all">("all");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const url = new URL("/api/hot", window.location.origin);
    if (refreshKey > 0) {
      url.searchParams.set("refresh", "1");
    }

    fetch(url, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const payload = (await response.json()) as HotTopicsResponse;
        if (payload.ok) {
          setState({
            status: "success",
            topics: payload.topics,
            retrievedAt: payload.retrievedAt,
            cached: payload.cached,
            source: payload.source,
            degraded: payload.degraded,
            warning: payload.warning,
          });
        } else {
          setState({ status: "error", message: payload.error.message });
        }
      })
      .catch((error: unknown) => {
        if ((error as { name?: string }).name !== "AbortError") {
          setState({
            status: "error",
            message: "暂时无法连接热榜服务，请稍后重试。",
          });
        }
      });

    return () => controller.abort();
  }, [refreshKey]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<HotCategoryId, number>();
    if (state.status === "success") {
      for (const topic of state.topics) {
        counts.set(topic.category, (counts.get(topic.category) ?? 0) + 1);
      }
    }
    return counts;
  }, [state]);

  const visibleTopics =
    state.status === "success"
      ? state.topics.filter(
          (topic) => category === "all" || topic.category === category,
        )
      : [];

  function refresh() {
    setState({ status: "loading" });
    setRefreshKey((current) => current + 1);
  }

  const sourceLabel =
    state.status === "success"
      ? state.source === "live"
        ? "实时热榜"
        : state.source === "cache"
          ? "短时缓存"
          : "备用热榜"
      : "";

  const degradedTitle =
    state.status === "success" && state.warning?.code === "QUOTA_EXCEEDED"
      ? "今日热榜额度已用完"
      : state.status === "success" && state.warning?.code === "RATE_LIMIT"
        ? "热榜请求过于频繁"
        : "实时热榜更新失败";

  return (
    <main className="hot-page">
      <section className="hot-hero">
        <div className="page-shell hot-hero-inner">
          <div>
            <div className="cosmic-kicker">
              <span>LIVE QUESTIONS</span>
              <i />
            </div>
            <h1>
              今天的人们，
              <span>正在追问什么？</span>
            </h1>
          </div>
          <div className="hot-hero-pulse" aria-hidden="true">
            <span />
            <span />
            <i>LIVE</i>
            <small>QUESTION PULSE</small>
          </div>
        </div>
      </section>

      <section className="page-shell hot-page-body">
        <div className="hot-category-bar" aria-label="热搜分类">
          <button
            className={category === "all" ? "is-active" : ""}
            type="button"
            onClick={() => setCategory("all")}
          >
            全部
            {state.status === "success" && <span>{state.topics.length}</span>}
          </button>
          {HOT_CATEGORIES.map((item) => (
            <button
              className={category === item.id ? "is-active" : ""}
              type="button"
              key={item.id}
              onClick={() => setCategory(item.id)}
            >
              {item.label}
              {categoryCounts.get(item.id) ? (
                <span>{categoryCounts.get(item.id)}</span>
              ) : null}
            </button>
          ))}
        </div>

        <div className="hot-page-head">
          <span className="cosmic-overline">ZHIHU HOT LIST</span>
          {state.status === "success" && (
            <div className="hot-refresh-meta">
              <span>
                {sourceLabel} · 检索时间 ·{" "}
                {formatTime(state.retrievedAt)}
              </span>
              <button type="button" onClick={refresh}>
                刷新热榜
              </button>
            </div>
          )}
        </div>

        {state.status === "loading" && (
          <div className="hot-page-loading" role="status">
            <span />
            <span />
            <span />
            <p>正在读取正在发生的讨论…</p>
          </div>
        )}

        {state.status === "error" && (
          <div className="hot-page-error" role="alert">
            <span className="cosmic-overline">HEAT SIGNAL LOST</span>
            <h2>热榜信号暂时中断</h2>
            <p>{state.message}</p>
            <button type="button" onClick={refresh}>
              重新连接
            </button>
          </div>
        )}

        {state.status === "success" && (
          <>
            {state.degraded && (
              <div className="hot-degraded-notice" role="status">
                <strong>{degradedTitle}</strong>
                <p>
                  当前展示的是 {formatTime(state.retrievedAt)} 保存的备用榜单。
                  {state.warning?.message}
                </p>
                <small>{state.warning?.code}</small>
              </div>
            )}

            <div className="hot-topic-stream">
              {visibleTopics.map((topic) => (
                <Link
                  className="hot-stream-row"
                  href={`/explore?q=${encodeURIComponent(topic.title)}`}
                  key={topic.id}
                >
                  <span className="hot-stream-rank">
                    {String(topic.rank).padStart(2, "0")}
                  </span>
                  <span className="hot-stream-line" aria-hidden="true">
                    <i />
                  </span>
                  <span className="hot-stream-copy">
                    <span>
                      {
                        HOT_CATEGORIES.find(
                          (item) => item.id === topic.category,
                        )?.label
                      }
                    </span>
                    <strong>{topic.title}</strong>
                    {topic.summary && <small>{topic.summary}</small>}
                  </span>
                  <span className="hot-stream-enter">
                    探索
                    <svg viewBox="0 0 18 18" aria-hidden="true">
                      <path d="M3 9h12M10 4l5 5-5 5" />
                    </svg>
                  </span>
                </Link>
              ))}
            </div>

            {visibleTopics.length === 0 && (
              <div className="hot-category-empty">
                <h3>这个分类暂时没有话题</h3>
                <p>自动分类可能存在误差，可以返回“全部”继续浏览。</p>
              </div>
            )}

            <p className="hot-classification-note">
              分类由标题与摘要自动判断，可能存在误差；排名始终保留知乎热榜原始顺序。
              “城市相关”不代表基于用户位置的本地热榜。
            </p>
          </>
        )}
      </section>
    </main>
  );
}
