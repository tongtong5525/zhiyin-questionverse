"use client";

import Link from "next/link";
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import type {
  LiveSearchFailure,
  LiveSearchResponse,
  LiveSearchSuccess,
} from "@/lib/live-search-types";
import { getVisitorId } from "@/lib/follow-client";
import { VISITOR_HEADER } from "@/lib/follow-types";
import { appendJourneyQuestion } from "@/lib/journey-query";
import { normalizeQuestionText } from "@/lib/question-identity";
import {
  CONTENT_TYPE_OPTIONS,
  DEFAULT_SEARCH_FILTERS,
  DEPTH_OPTIONS,
  DOMAIN_OPTIONS,
  SEARCH_SORT_OPTIONS,
  buildSearchResults,
  classificationTooltip,
  compositeCoverageLabel,
  hasActiveSearchFilters,
  type ContentTypeFilter,
  type DepthFilter,
  type DomainFilter,
  type SearchFilters,
  type SearchSort,
} from "@/lib/search-ranking";
import { KNOWLEDGE_CATEGORY_META } from "@/lib/search-knowledge";
import type { TopicExplorationOrientation } from "@/lib/topic-data";
import { LiveZhihuDiscovery } from "./live-zhihu-discovery";
import {
  LiveZhidaInterpretation,
  type ZhidaPanelSnapshot,
} from "./live-zhida-interpretation";
import { ViewpointFavoriteButton } from "./viewpoint-favorite-button";

type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: LiveSearchSuccess }
  | { status: "error"; error: LiveSearchFailure["error"] };

const errorCopy: Record<
  LiveSearchFailure["error"]["code"],
  { title: string; hint: string }
> = {
  INVALID_QUERY: {
    title: "这个问法还缺少信息",
    hint: "请输入至少 2 个字，最好写成可以直接回答的问题。",
  },
  CLI_UNAVAILABLE: {
    title: "搜索服务尚未就绪",
    hint: "请稍后重试。",
  },
  CLI_BLOCKED: {
    title: "知乎搜索暂时受限",
    hint: "请稍后重试。",
  },
  AUTH_REQUIRED: {
    title: "知乎搜索连接尚未就绪",
    hint: "请稍后重试。",
  },
  AUTH_INVALID: {
    title: "知乎搜索连接已失效",
    hint: "请稍后重试。",
  },
  RATE_LIMIT: {
    title: "搜索请求过于频繁",
    hint: "这是接口限流，不代表没有相关内容。请稍后重新检索。",
  },
  QUOTA_EXCEEDED: {
    title: "今天的知乎搜索额度已用完",
    hint: "请到知乎开放平台查看额度恢复时间。",
  },
  NETWORK_ERROR: {
    title: "暂时连接不上知乎",
    hint: "请检查网络后重试。当前页面不会把失败误报成“没有结果”。",
  },
  TIMEOUT: {
    title: "这次检索超时了",
    hint: "问题可能较宽泛，换一种更具体的问法也可能更快。",
  },
  EMPTY_RESULTS: {
    title: "没有找到可展示的回答",
    hint: "可以缩短关键词、换同义词，或直接搜索一个具体问题。",
  },
  UPSTREAM_ERROR: {
    title: "知乎搜索服务暂时异常",
    hint: "请稍后重试；如果问题持续出现，请保留请求编号。",
  },
};

const curatedQueries = /ai.+教师|教师.+ai|取代教师|替代教师/i;

function formatTimestamp(iso: string) {
  const date = new Date(iso);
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

function SearchLoading({ query }: { query: string }) {
  return (
    <div className="live-loading" role="status">
      <div className="live-loading-signal" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <span className="section-kicker">SEARCHING REAL DISCUSSIONS</span>
      <h2>正在寻找“{query}”背后的真实回答</h2>
      <p>检索知乎内容、整理作者和原文链接，不会用网络失败伪装成空结果。</p>
      <div className="live-loading-lines">
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}

export function LiveSearchExperience({
  initialQuery,
  initialQuestionId,
  orientation,
}: {
  initialQuery?: string;
  initialQuestionId?: string;
  orientation?: TopicExplorationOrientation;
}) {
  const router = useRouter();
  const query = normalizeQuestionText(initialQuery);
  const questionId = initialQuestionId?.trim().toLowerCase();
  const [refreshKey, setRefreshKey] = useState(0);
  const [followState, setFollowState] = useState<{
    query: string;
    status: "idle" | "loading" | "success" | "error";
    message: string;
    slug?: string;
    questionId?: string;
  }>({ query: "", status: "idle", message: "" });
  const [searchState, setSearchState] = useState<SearchState>({
    status: query ? "loading" : "idle",
  });
  const [filters, setFilters] =
    useState<SearchFilters>(DEFAULT_SEARCH_FILTERS);
  const [showExpansion, setShowExpansion] = useState(true);
  const [aiPanelState, setAiPanelState] = useState<ZhidaPanelSnapshot>({
    status: "idle",
    hasAnswer: false,
    hasFirstContent: false,
    cached: false,
  });
  const isAiFilter = filters.contentType === "ai-interpretation";
  const sourceFilters = useMemo<SearchFilters>(
    () =>
      isAiFilter
        ? { ...filters, contentType: "all" }
        : filters,
    [filters, isAiFilter],
  );

  const searchResults = useMemo(() => {
    if (searchState.status !== "success") return null;
    const items = showExpansion
      ? searchState.data.items
      : searchState.data.items.filter(
          (item) => item.retrievalOrigin !== "expansion",
        );
    return buildSearchResults(
      items,
      sourceFilters,
      searchState.data.retrievedAt,
    );
  }, [searchState, showExpansion, sourceFilters]);
  const displayedSourceItems = useMemo(
    () =>
      searchResults?.filtered.filter(
        (entry) => entry.knowledgeCategory === "direct",
      ) ?? [],
    [searchResults],
  );
  const activeFilters = hasActiveSearchFilters(filters);
  const isEmptyResult =
    searchState.status === "error" &&
    searchState.error.code === "EMPTY_RESULTS";

  const aiFilterStatus = useMemo(() => {
    if (aiPanelState.status === "idle") {
      return {
        label: "尚未生成",
        detail:
          "独立 AI 区域待生成；点击“AI 帮我理解这个知识”后才会调用知乎直答。",
      };
    }
    if (aiPanelState.status === "connecting") {
      return {
        label: "生成中",
        detail: "正在完成额度预检并连接知乎直答。",
      };
    }
    if (aiPanelState.status === "generating") {
      return {
        label: aiPanelState.hasFirstContent ? "首字已显示" : "等待首字",
        detail: aiPanelState.hasAnswer
          ? "AI 回答正在流式写入独立区域，不计入知乎来源。"
          : "上游已连接，尚未收到最终回答内容。",
      };
    }
    if (aiPanelState.status === "complete") {
      return {
        label: aiPanelState.cached ? "缓存已重放" : "已生成",
        detail:
          "AI 解读已完成，可在独立区域阅读；阅读区不计入来源或快照。",
      };
    }
    if (aiPanelState.status === "cancelled") {
      return {
        label: "已取消",
        detail: "本次 AI 解读已取消，已收到片段不作为完整回答。",
      };
    }
    return {
      label: "生成失败",
      detail: "AI 生成失败不等同于知乎来源为空，可在独立区域主动重试。",
    };
  }, [aiPanelState]);

  const locateAiPanel = useCallback(() => {
    const panel = document.getElementById("live-zhida-interpretation");
    if (!panel) return;
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => panel.focus({ preventScroll: true }), 220);
  }, []);

  useEffect(() => {
    if (!isAiFilter) return;
    const frame = window.requestAnimationFrame(locateAiPanel);
    return () => window.cancelAnimationFrame(frame);
  }, [isAiFilter, locateAiPanel]);

  useEffect(() => {
    if (!query || !questionId) {
      return;
    }

    const controller = new AbortController();

    const url = new URL("/api/search", window.location.origin);
    url.searchParams.set("q", query);
    url.searchParams.set("expand", "1");
    if (refreshKey > 0) {
      url.searchParams.set("refresh", "1");
    }

    fetch(url, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        const payload = (await response.json()) as LiveSearchResponse;
        if (payload.ok) {
          setShowExpansion(true);
          setSearchState({ status: "success", data: payload });
          return;
        }

        setSearchState({ status: "error", error: payload.error });
      })
      .catch((error: unknown) => {
        if ((error as { name?: string }).name === "AbortError") {
          return;
        }

        setSearchState({
          status: "error",
          error: {
            code: "NETWORK_ERROR",
            message: "页面无法连接本站搜索接口，请刷新后重试。",
          },
        });
      });

    return () => controller.abort();
  }, [query, questionId, refreshKey]);

  const isCuratedQuery = useMemo(
    () => curatedQueries.test(query),
    [query],
  );

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextQuery = String(
      new FormData(event.currentTarget).get("query") ?? "",
    ).trim();
    if (!nextQuery) {
      return;
    }

    if (nextQuery === query) {
      setSearchState({ status: "loading" });
      setRefreshKey((current) => current + 1);
      return;
    }

    setSearchState({ status: "loading" });
    router.push(`/explore?q=${encodeURIComponent(nextQuery)}`);
  }

  function refreshSearch() {
    setSearchState({ status: "loading" });
    setRefreshKey((current) => current + 1);
  }

  function focusSearchInput() {
    const input = document.getElementById("live-search-input");
    input?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => input?.focus({ preventScroll: true }), 180);
  }

  function clearFilters() {
    setFilters((current) => ({
      ...current,
      contentType: "all",
      domain: "all",
      depth: "all",
      knowledgeCategory: "all",
    }));
  }

  function exploreSuggestion(suggestion: string) {
    setSearchState({ status: "loading" });
    router.push(`/explore?q=${encodeURIComponent(suggestion)}`);
  }

  async function followLiveQuestion() {
    setFollowState({ query, status: "loading", message: "" });
    try {
      const response = await fetch("/api/live-follow", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [VISITOR_HEADER]: getVisitorId(),
        },
        body: JSON.stringify({
          query,
          questionId,
        }),
      });
      const payload = (await response.json()) as
        | {
            ok: true;
            questionId: string;
            slug: string;
            title: string;
            snapshotId: string | null;
            alreadyFollowing: boolean;
          }
        | {
            ok: false;
            error: { message?: string };
          };

      if (!payload.ok) {
        throw new Error(payload.error.message || "暂时无法关注这个问题。");
      }

      setFollowState({
        query,
        status: "success",
        message: payload.alreadyFollowing
          ? "这个问题已经在你的关注中。"
          : "问题、当前来源和基线快照已经保存。",
        slug: payload.slug,
        questionId: payload.questionId,
      });
      router.replace(
        appendJourneyQuestion("/explore", query, payload.questionId),
      );
    } catch (error) {
      setFollowState({
        query,
        status: "error",
        message:
          error instanceof Error ? error.message : "关注失败，请稍后重试。",
      });
    }
  }

  return (
    <main className="live-search-page" id="top">
      <section className="live-search-hero">
        <div className="page-shell wrap live-search-hero-inner">
          <div className="live-search-copy">
            <h1 className="sr-only">知乎问题搜索结果</h1>

            <form className="live-search-form" onSubmit={submitSearch}>
              <span className="search-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="m16 16 4 4" />
                </svg>
              </span>
              <label className="live-search-label" htmlFor="live-search-input">
                问题
              </label>
              <input
                id="live-search-input"
                name="query"
                key={query}
                defaultValue={query}
                placeholder="例如：在线教育真正解决了什么？"
                autoComplete="off"
                maxLength={100}
              />
              <button type="submit">
                {searchState.status === "loading" ? "检索中…" : "搜索知乎"}
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M4 10h11M11 6l4 4-4 4" />
                </svg>
              </button>
              <p className="sr-only" role="status" aria-live="polite">
                {searchState.status === "loading"
                  ? "正在检索知乎内容"
                  : searchState.status === "success"
                    ? `检索完成，正在展示 ${displayedSourceItems.length} 条直接匹配内容`
                    : searchState.status === "error"
                      ? searchState.error.message
                      : ""}
              </p>
            </form>

            <div className="live-search-suggestions">
              <span>试试这些具体问题：</span>
              {["远程办公会削弱团队信任吗", "大学生应该如何选择第一份工作"].map(
                (suggestion) => (
                  <button
                    type="button"
                    key={suggestion}
                    onClick={() => exploreSuggestion(suggestion)}
                  >
                    {suggestion}
                  </button>
                ),
              )}
            </div>
          </div>

        </div>
      </section>

      <section
        className="page-shell wrap live-search-body"
        aria-label="知乎检索结果"
      >
        {orientation && (
          <section className="live-topic-orientation">
            <div className="live-topic-orientation-copy">
              <div className="live-topic-orientation-kicker">
                <span>从「{orientation.topicTitle}」进入</span>
                <i />
                <span>{orientation.kind}</span>
              </div>
              <h2>{orientation.title}</h2>
              <p>{orientation.description}</p>
              <div className="live-topic-orientation-meta">
                <span>{orientation.topicTitle}</span>
                <i />
                <span>{orientation.category}</span>
                {orientation.tags.map((tag) => (
                  <b key={tag}>{tag}</b>
                ))}
              </div>
              <div className="live-topic-orientation-angles">
                <span>这条线索可以从三处展开</span>
                <ol>
                  {orientation.explorationAngles.map((angle) => (
                    <li key={angle}>{angle}</li>
                  ))}
                </ol>
              </div>
            </div>
          </section>
        )}

        {!query && (
          <section className="live-search-empty">
            <span className="section-kicker">START WITH A QUESTION</span>
            <h2>从一个真实的问题开始</h2>
            <p>
              搜索后得到的是来源展厅草稿：回答、作者和原文关系的真实呈现，不包含未经核验的立场标签。
            </p>
          </section>
        )}

        {query && searchState.status === "loading" && (
          <SearchLoading query={query} />
        )}

        {query && isEmptyResult && searchState.status === "error" && (
          <section
            className="live-search-empty live-search-no-results"
            role="status"
            aria-live="polite"
          >
            <span className="section-kicker">NO MATCHES IN THIS SEARCH</span>
            <h2>这次没有找到可展示的内容</h2>
            <p>{searchState.error.message}</p>
            <small>
              状态 · EMPTY_RESULTS。这是知乎本次检索的空结果，不是网络失败、限流或额度耗尽。
            </small>
            {searchState.error.requestId && (
              <span className="request-id">
                Request ID · {searchState.error.requestId}
              </span>
            )}
            <div className="error-actions">
              <button
                className="button button-primary"
                type="button"
                onClick={focusSearchInput}
              >
                修改问题
              </button>
              <button
                className="button button-ghost"
                type="button"
                onClick={refreshSearch}
              >
                用当前问题重新检索
              </button>
            </div>
          </section>
        )}

        {query && searchState.status === "error" && !isEmptyResult && (
          <section className="live-search-error" role="alert">
            <div className="error-code">{searchState.error.code}</div>
            <div>
              <span className="section-kicker">SEARCH COULD NOT FINISH</span>
              <h2>{errorCopy[searchState.error.code].title}</h2>
              <p>{searchState.error.message}</p>
              <small>{errorCopy[searchState.error.code].hint}</small>
              {searchState.error.requestId && (
                <span className="request-id">
                  Request ID · {searchState.error.requestId}
                </span>
              )}
              <div className="error-actions">
                <button
                  className="button button-primary"
                  type="button"
                  onClick={refreshSearch}
                >
                  重新检索
                </button>
                {searchState.error.actionUrl && (
                  <a
                    className="button button-ghost"
                    href={searchState.error.actionUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    打开知乎开放平台
                  </a>
                )}
              </div>
            </div>
          </section>
        )}

        {query && searchState.status === "success" && (
          <>
            <div className="live-result-heading">
              <div>
                <span className="section-kicker">ZHIHU ANSWER SUMMARY</span>
                <h2>知乎回答摘要：关于“{query}”</h2>
              </div>
              <div className="live-result-actions">
                <span>
                  <i />
                  {searchState.data.meta.provider === "global"
                    ? "备用来源"
                    : "检索成功"}
                  {" · "}
                  {formatTimestamp(searchState.data.retrievedAt)}
                </span>
                <button
                  type="button"
                  onClick={refreshSearch}
                >
                  刷新结果
                </button>
                {!isCuratedQuery && (
                  <button
                    className="live-follow-button"
                    type="button"
                    disabled={
                      followState.query === query &&
                      followState.status === "loading"
                    }
                    onClick={followLiveQuestion}
                  >
                    {followState.query === query &&
                    followState.status === "loading"
                      ? "保存关注中…"
                      : followState.query === query &&
                          followState.status === "success"
                        ? "已关注"
                        : "关注这个问题"}
                  </button>
                )}
              </div>
            </div>

            {searchState.data.meta.provider === "global" && (
              <div
                className="live-follow-notice live-provider-notice"
                role="status"
              >
                <span>
                  知乎专用搜索额度已用完。本次结果来自全网索引中筛出的知乎原文。
                </span>
              </div>
            )}

            <section
              className="live-search-filters"
              aria-labelledby="live-search-filters-title"
            >
              <div className="live-filter-heading">
                <div>
                  <span className="section-kicker">SCOPE THIS RESULT SET</span>
                  <h3 id="live-search-filters-title">排序与筛选</h3>
                </div>
                <div className="live-filter-summary">
                  <span role="status" aria-live="polite">
                    {isAiFilter ? (
                      <>
                        知乎原文 {displayedSourceItems.length} 条 ·
                        AI 独立区域 {aiFilterStatus.label}
                      </>
                    ) : (
                      <>当前显示 {displayedSourceItems.length} 条</>
                    )}
                  </span>
                  {activeFilters && (
                    <button type="button" onClick={clearFilters}>
                      清除筛选
                    </button>
                  )}
                </div>
              </div>

              <div className="live-filter-controls">
                <label>
                  <span>排序方式</span>
                  <select
                    name="sort"
                    value={filters.sort}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        sort: event.target.value as SearchSort,
                      }))
                    }
                  >
                    {SEARCH_SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>内容类型</span>
                  <select
                    name="contentType"
                    value={filters.contentType}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        contentType: event.target
                          .value as ContentTypeFilter,
                      }))
                    }
                  >
                    {CONTENT_TYPE_OPTIONS.map((option) => (
                      <option
                        key={option.value}
                        value={option.value}
                      >
                        {option.label}
                        {"note" in option ? `（${option.note}）` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>所属领域</span>
                  <select
                    name="domain"
                    value={filters.domain}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        domain: event.target.value as DomainFilter,
                      }))
                    }
                  >
                    {DOMAIN_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>知识深度</span>
                  <select
                    name="depth"
                    value={filters.depth}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        depth: event.target.value as DepthFilter,
                      }))
                    }
                  >
                    {DEPTH_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {isAiFilter && (
                <div
                  className="live-ai-filter-state"
                  data-ai-filter-status={aiPanelState.status}
                  role="status"
                  aria-live="polite"
                >
                  <div>
                    <span>AI 知识解读 · 独立内容类型</span>
                    <strong>{aiFilterStatus.label}</strong>
                    <p>{aiFilterStatus.detail}</p>
                  </div>
                  <button type="button" onClick={locateAiPanel}>
                    定位到独立 AI 区域
                  </button>
                </div>
              )}
            </section>

            {isCuratedQuery && (
              <Link
                className="curated-result-banner"
                href={appendJourneyQuestion(
                  "/exhibition/ai-teacher",
                  query,
                  questionId,
                )}
              >
                <div>
                  <span>精编展厅已开放</span>
                  <strong>打开“AI 会取代教师吗”完整策展版本</strong>
                </div>
                <span>6 个观点 · 7 条来源 · 观点对撞 ↗</span>
              </Link>
            )}

            {followState.query === query &&
              followState.message &&
              followState.status !== "idle" && (
                <div
                  className={`live-follow-notice is-${followState.status}`}
                  role="status"
                >
                  <span>{followState.message}</span>
                  {followState.status === "success" && (
                    <Link href="/following">打开我的关注 →</Link>
                  )}
                </div>
              )}

            <div className="live-results-layout">
              <section className="live-source-list" aria-label="知乎搜索结果">
                {KNOWLEDGE_CATEGORY_META.filter(
                  (category) => category.value === "direct",
                ).map((category) => {
                  const categoryItems =
                    searchResults?.filtered.filter(
                      (entry) =>
                        entry.knowledgeCategory === category.value,
                    ) ?? [];
                  return (
                    <section
                      className="live-knowledge-category"
                      key={category.value}
                      data-knowledge-category={category.value}
                      aria-labelledby={`live-knowledge-category-${category.value}`}
                    >
                      <div className="live-knowledge-category-heading">
                        <div>
                          <span id={`live-knowledge-category-${category.value}`}>
                            {category.label}
                          </span>
                        </div>
                        <strong>{categoryItems.length} 条</strong>
                      </div>

                      {categoryItems.map((entry, index) => {
                        const {
                          item,
                          contentKind,
                          domain,
                          depth,
                          qualityScore,
                          compositeFieldCount,
                          compositeCoverageTier,
                        } = entry;
                        return (
                          <article
                            className="live-source-card"
                            key={item.id}
                            data-content-type={contentKind}
                            data-domain={domain.value}
                            data-depth={depth.value}
                            data-composite-fields={compositeFieldCount}
                            data-coverage-tier={compositeCoverageTier}
                            data-knowledge-category={category.value}
                          >
                            <div className="live-source-number">
                              {String(index + 1).padStart(2, "0")}
                            </div>
                            <div className="live-source-content">
                              <div className="live-source-meta">
                                <span>{item.contentType}</span>
                                <span>
                                  {item.publishedAt}
                                  {item.timeBasis === "CreateTime"
                                    ? " · 创建时间"
                                    : item.timeBasis === "EditTime"
                                      ? " · 编辑时间"
                                      : ""}
                                </span>
                                {(item.authorBadge ||
                                  item.authorSignature) && (
                                  <span>
                                    {item.authorBadge ||
                                      item.authorSignature}
                                  </span>
                                )}
                                <span>
                                  权威等级{" "}
                                  {item.authorityLevel ?? "未知"}
                                </span>
                                <span
                                  className={`live-composite-evidence is-${compositeCoverageTier}`}
                                  title={
                                    qualityScore === null
                                      ? "没有可用于综合排序的字段"
                                      : `实际可用字段的加权归一化分为 ${Math.round(qualityScore * 100)}%`
                                  }
                                >
                                  综合依据 {compositeFieldCount}/5 ·{" "}
                                  {compositeCoverageLabel(
                                    compositeCoverageTier,
                                  )}
                                  {qualityScore !== null
                                    ? ` · 字段分 ${Math.round(qualityScore * 100)}%`
                                    : ""}
                                </span>
                                <span
                                  className="live-classification-tag"
                                  title={classificationTooltip(domain)}
                                  aria-label={`领域：${domain.label}。${classificationTooltip(domain)}`}
                                >
                                  领域 · {domain.label}
                                  {domain.value !== "uncategorized" && (
                                    <small>
                                      {Math.round(domain.confidence * 100)}%
                                    </small>
                                  )}
                                </span>
                                <span
                                  className="live-classification-tag"
                                  title={classificationTooltip(depth)}
                                  aria-label={`知识深度：${depth.label}。${classificationTooltip(depth)}`}
                                >
                                  深度 · {depth.label}
                                  {depth.value !== "uncategorized" && (
                                    <small>
                                      {Math.round(depth.confidence * 100)}%
                                    </small>
                                  )}
                                </span>
                              </div>
                              <h3>{item.title}</h3>
                              <p>{item.excerpt}</p>
                              <div className="live-source-footer">
                                <span className="live-author">
                                  <i>{item.author.slice(0, 1)}</i>
                                  {item.author}
                                </span>
                                <span>
                                  {item.voteUpCount === null
                                    ? "赞同数未知"
                                    : `${item.voteUpCount} 赞同`}
                                </span>
                                <span>
                                  {item.commentCount === null
                                    ? "评论数未知"
                                    : `${item.commentCount} 评论`}
                                </span>
                                <span className="live-source-actions">
                                  <ViewpointFavoriteButton
                                    question={query}
                                    questionId={questionId}
                                    viewpointId={item.id}
                                    title={item.title}
                                    compact
                                  />
                                  <a
                                    href={item.url}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    打开知乎原文
                                    <svg
                                      viewBox="0 0 18 18"
                                      aria-hidden="true"
                                    >
                                      <path d="M6 3h7v7M13 3 5 11M11.5 9.5V13h-9V4h3.5" />
                                    </svg>
                                  </a>
                                </span>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </section>
                  );
                })}
                {displayedSourceItems.length === 0 && (
                  <section className="live-filter-empty" role="status">
                    <span className="section-kicker">NO MATCHES IN THIS SET</span>
                    <h3>当前筛选组合没有结果</h3>
                    <p>可以清除筛选，或换成更宽泛的领域与知识深度。</p>
                    <button type="button" onClick={clearFilters}>
                      清除筛选并查看全部结果
                    </button>
                  </section>
                )}
              </section>
            </div>

            <LiveZhihuDiscovery query={query} />

            <LiveZhidaInterpretation
              key={`${query}:${questionId ?? ""}`}
              query={query}
              questionId={questionId}
              filterActive={isAiFilter}
              onPanelStateChange={setAiPanelState}
            />

            <section className="live-time-machine-handoff" aria-labelledby="live-time-machine-title">
              <div>
                <span className="section-kicker">NEXT · VIEWPOINT OVERVIEW</span>
                <h2 id="live-time-machine-title">读完回答摘要，先看清讨论焦点与核心分歧</h2>
              </div>
              {questionId ? (
                <Link
                  href={appendJourneyQuestion(
                    "/overview",
                    query,
                    questionId,
                  )}
                >
                  进入观点速览
                  <span aria-hidden="true">→</span>
                </Link>
              ) : (
                <span className="live-follow-notice is-error">
                  当前问题缺少 questionId，请从首页重新进入。
                </span>
              )}
            </section>
          </>
        )}
      </section>
    </main>
  );
}
