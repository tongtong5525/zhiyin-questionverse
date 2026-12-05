"use client";

import { useState } from "react";
import type {
  ZhihuAnswerSummaryItem,
  ZhihuDiscoveryFailure,
  ZhihuQuestionAnswersResponse,
  ZhihuQuestionRecommendation,
  ZhihuQuestionRecommendationResponse,
} from "@/lib/zhihu-discovery-types";
import {
  filterRecommendationRelevance,
  type RecommendationRelevance,
} from "@/lib/discovery-relevance";

type RecommendationState =
  | { status: "idle" }
  | { status: "loading" }
  | {
      status: "success";
      items: ZhihuQuestionRecommendation[];
      relevance: RecommendationRelevance;
      cached: boolean;
      retrievedAt: string;
    }
  | { status: "error"; error: ZhihuDiscoveryFailure["error"] };

type AnswerState =
  | { status: "idle" }
  | {
      status: "loading";
      questionUrl: string;
      loadingMore: boolean;
      items: ZhihuAnswerSummaryItem[];
      cached?: boolean;
    }
  | {
      status: "success";
      questionUrl: string;
      items: ZhihuAnswerSummaryItem[];
      paging: {
        IsEnd: boolean | null;
        NextOffset: number | null;
        Totals: number | null;
        IsComplete: boolean;
      };
      cached: boolean;
      retrievedAt: string;
    }
  | {
      status: "error";
      questionUrl: string;
      offset: number;
      loadingMore: boolean;
      items: ZhihuAnswerSummaryItem[];
      error: ZhihuDiscoveryFailure["error"];
    };

const discoveryErrorCopy: Record<
  ZhihuDiscoveryFailure["error"]["code"],
  { title: string; hint: string }
> = {
  INVALID_QUERY: {
    title: "当前关键词不能用于问题推荐",
    hint: "请返回搜索框，换成一个更具体的主题或问题。",
  },
  INVALID_QUESTION_URL: {
    title: "问题链接不完整",
    hint: "无法读取该问题链接，请重新选择问题。",
  },
  INVALID_OFFSET: {
    title: "分页位置无效",
    hint: "已停止继续加载，请重新选择问题。",
  },
  INVALID_LIMIT: {
    title: "分页数量无效",
    hint: "已停止继续加载，请重新选择问题。",
  },
  AUTH_REQUIRED: {
    title: "相关问题服务尚未就绪",
    hint: "请稍后重试。",
  },
  AUTH_INVALID: {
    title: "知乎连接已失效",
    hint: "请稍后重试。",
  },
  RATE_LIMIT: {
    title: "问题发现请求受限",
    hint: "这不代表没有相关问题。本页不会自动重试，请稍后手动请求。",
  },
  QUOTA_EXCEEDED: {
    title: "今日相关问题额度已用完",
    hint: "请稍后再试。",
  },
  NETWORK_ERROR: {
    title: "暂时连接不上知乎",
    hint: "请检查网络后重试。",
  },
  TIMEOUT: {
    title: "问题发现请求超时",
    hint: "本次没有自动重试，可稍后主动再试。",
  },
  EMPTY_RESULTS: {
    title: "没有找到真实相关问题",
    hint: "可以换一个更具体的问题继续查找。",
  },
  UPSTREAM_ERROR: {
    title: "知乎问题发现服务暂时异常",
    hint: "请稍后手动重试；如果持续出现，请保留请求编号。",
  },
};

function QuotaLine({
  error,
}: {
  error: ZhihuDiscoveryFailure["error"];
}) {
  if (error.quotaRemaining === undefined) return null;
  return (
    <small>
      {error.quotaRemaining === null
        ? "问题发现剩余额度暂时无法确认。"
        : `问题发现剩余额度：${error.quotaRemaining} 次。`}
    </small>
  );
}

function DiscoveryError({
  error,
  onRetry,
  retryLabel,
}: {
  error: ZhihuDiscoveryFailure["error"];
  onRetry: () => void;
  retryLabel: string;
}) {
  const copy = discoveryErrorCopy[error.code];
  return (
    <div className="live-discovery-error" role="alert">
      <div>
        <span>{error.code}</span>
        <strong>{copy.title}</strong>
        <p>{error.message}</p>
        <small>{copy.hint}</small>
        <QuotaLine error={error} />
        {error.requestId && (
          <small>Request ID · {error.requestId}</small>
        )}
      </div>
      {!["AUTH_REQUIRED", "AUTH_INVALID", "QUOTA_EXCEEDED"].includes(
        error.code,
      ) && (
        <button type="button" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export function LiveZhihuDiscovery({ query }: { query: string }) {
  const [recommendationState, setRecommendationState] =
    useState<RecommendationState>({ status: "idle" });
  const [answerState, setAnswerState] = useState<AnswerState>({
    status: "idle",
  });
  const [expandedQuestionUrl, setExpandedQuestionUrl] = useState<
    string | null
  >(null);

  async function loadRecommendations() {
    if (recommendationState.status === "loading") return;
    setRecommendationState({ status: "loading" });

    try {
      const url = new URL(
        "/api/zhihu/question-discovery/recommendations",
        window.location.origin,
      );
      url.searchParams.set("q", query);
      url.searchParams.set("count", "5");
      const response = await fetch(url, { cache: "no-store" });
      const payload =
        (await response.json()) as ZhihuQuestionRecommendationResponse;

      if (!payload.ok) {
        setRecommendationState({ status: "error", error: payload.error });
        return;
      }

      const relevance = filterRecommendationRelevance(
        query,
        payload.items,
      );
      setRecommendationState({
        status: "success",
        items: relevance.items,
        relevance,
        cached: payload.meta.cached,
        retrievedAt: payload.retrievedAt,
      });
    } catch {
      setRecommendationState({
        status: "error",
        error: {
          code: "NETWORK_ERROR",
          message: "页面无法连接本站问题发现接口。",
        },
      });
    }
  }

  async function requestAnswers(questionUrl: string, offset = 0) {
    if (answerState.status === "loading") return;
    const previousItems =
      answerState.status === "success" ||
      answerState.status === "error"
        ? answerState.items
        : [];
    const loadingMore = offset > 0;

    setExpandedQuestionUrl(questionUrl);
    setAnswerState({
      status: "loading",
      questionUrl,
      loadingMore,
      items: loadingMore ? previousItems : [],
    });

    try {
      const url = new URL(
        "/api/zhihu/question-discovery/answers",
        window.location.origin,
      );
      url.searchParams.set("questionUrl", questionUrl);
      url.searchParams.set("offset", String(offset));
      url.searchParams.set("limit", "10");
      const response = await fetch(url, { cache: "no-store" });
      const payload =
        (await response.json()) as ZhihuQuestionAnswersResponse;

      if (!payload.ok) {
        setAnswerState({
          status: "error",
          questionUrl,
          offset,
          loadingMore,
          items: loadingMore ? previousItems : [],
          error: payload.error,
        });
        return;
      }

      setAnswerState({
        status: "success",
        questionUrl,
        items: loadingMore
          ? [...previousItems, ...payload.items]
          : payload.items,
        paging: payload.paging,
        cached: payload.meta.cached,
        retrievedAt: payload.retrievedAt,
      });
    } catch {
      setAnswerState({
        status: "error",
        questionUrl,
        offset,
        loadingMore,
        items: loadingMore ? previousItems : [],
        error: {
          code: "NETWORK_ERROR",
          message: "页面无法连接本站回答摘要接口。",
        },
      });
    }
  }

  function toggleAnswers(question: ZhihuQuestionRecommendation) {
    if (answerState.status === "loading") return;
    const isCurrent =
      (answerState.status === "success" ||
        answerState.status === "error") &&
      answerState.questionUrl === question.Url;

    if (isCurrent && expandedQuestionUrl === question.Url) {
      setExpandedQuestionUrl(null);
      return;
    }

    if (isCurrent) {
      setExpandedQuestionUrl(question.Url);
      return;
    }

    void requestAnswers(question.Url);
  }

  const currentAnswers =
    answerState.status === "loading" ||
    answerState.status === "success" ||
    answerState.status === "error"
      ? answerState
      : null;
  const selectedQuestion =
    recommendationState.status === "success" && currentAnswers
      ? recommendationState.items.find(
          (item) => item.Url === currentAnswers.questionUrl,
        )
      : undefined;

  return (
    <section
      className="live-related-discovery"
      aria-labelledby="live-related-discovery-title"
    >
      <div className="live-related-heading">
        <div>
          <span className="section-kicker">RELATED REAL QUESTIONS</span>
          <h2 id="live-related-discovery-title">相关知乎问题</h2>
        </div>
        {recommendationState.status === "idle" && (
          <button type="button" onClick={loadRecommendations}>
            查找相关问题
          </button>
        )}
        {recommendationState.status === "loading" && (
          <span className="live-discovery-status" role="status">
            正在按需查找真实问题…
          </span>
        )}
        {recommendationState.status === "success" &&
          recommendationState.items.length > 0 && (
            <span className="live-discovery-cache-note">
              知乎真实问题 · {recommendationState.items.length} 条
            </span>
          )}
      </div>

      {recommendationState.status === "error" && (
        <DiscoveryError
          error={recommendationState.error}
          onRetry={() => void loadRecommendations()}
          retryLabel="再次查找相关问题"
        />
      )}

      {recommendationState.status === "success" &&
        recommendationState.items.length === 0 && (
          <div className="live-discovery-empty" role="status">
            <strong>
              {recommendationState.relevance.upstreamCount > 0
                ? "知乎候选未命中当前专业关系"
                : "没有返回真实相关问题"}
            </strong>
            <p>
              {recommendationState.relevance.upstreamCount > 0
                ? "暂无与当前词条直接相关的知乎问题。"
                : "从知乎真实问题中查找与当前词条直接相关的内容。"}
            </p>
          </div>
        )}

      {recommendationState.status === "success" &&
        recommendationState.items.length > 0 && (
          <div className="live-related-list">
            {recommendationState.items.map((item, index) => {
              const expanded =
                expandedQuestionUrl === item.Url &&
                currentAnswers?.questionUrl === item.Url;
              const thisAnswerState =
                currentAnswers?.questionUrl === item.Url
                  ? currentAnswers
                  : null;
              const loadingThis =
                thisAnswerState?.status === "loading";

              return (
                <article className="live-related-question" key={item.Url}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <a
                      href={item.Url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <strong>{item.Title}</strong>
                      <small>打开知乎原问题 ↗</small>
                    </a>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      disabled={answerState.status === "loading"}
                      onClick={() => toggleAnswers(item)}
                    >
                      {loadingThis
                        ? "读取服务端摘要中…"
                        : expanded
                          ? "收起回答摘要"
                          : "按需查看回答摘要"}
                    </button>

                    {expanded &&
                      thisAnswerState?.status === "loading" &&
                      thisAnswerState.items.length === 0 && (
                        <div
                          className="live-answer-loading"
                          role="status"
                        >
                          正在读取回答摘要…
                        </div>
                      )}

                    {expanded &&
                      (thisAnswerState?.status === "success" ||
                        thisAnswerState?.status === "error") && (
                        <div className="live-answer-panel">
                          {thisAnswerState.items.map(
                            (answer, answerIndex) => (
                              <article
                                className="live-answer-summary"
                                key={`${answer.ContentToken ?? answer.Url}:${answerIndex}`}
                              >
                                <div>
                                  <span>知乎回答摘要</span>
                                  <span>
                                    {answer.ContentType ??
                                      "内容类型未知"}
                                  </span>
                                </div>
                                <p>{answer.Summary}</p>
                                <a
                                  href={answer.Url}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  打开知乎原回答 ↗
                                </a>
                              </article>
                            ),
                          )}

                          {thisAnswerState.status === "error" && (
                            <DiscoveryError
                              error={thisAnswerState.error}
                              onRetry={() =>
                                void requestAnswers(
                                  item.Url,
                                  thisAnswerState.offset,
                                )
                              }
                              retryLabel="重新读取本页摘要"
                            />
                          )}

                          {thisAnswerState.status === "success" &&
                            thisAnswerState.items.length === 0 && (
                              <div
                                className="live-answer-empty"
                                role="status"
                              >
                                本页没有可展示的回答摘要。
                              </div>
                            )}

                          {thisAnswerState.status === "success" &&
                            (() => {
                              const { paging } =
                                thisAnswerState;
                              if (!paging.IsComplete) {
                                return (
                                  <p className="live-pagination-state is-warning">
                                    回答摘要的分页信息不完整，已停止继续加载。
                                  </p>
                                );
                              }
                              if (paging.IsEnd === true) {
                                return (
                                  <p className="live-pagination-state">
                                    已到达回答摘要末页
                                    {paging.Totals !== null
                                      ? `（共 ${paging.Totals} 项）`
                                      : ""}
                                    。
                                  </p>
                                );
                              }
                              return (
                                <button
                                  className="live-load-more-answers"
                                  type="button"
                                  disabled={answerState.status === "loading"}
                                  onClick={() =>
                                    void requestAnswers(
                                      item.Url,
                                      paging.NextOffset!,
                                    )
                                  }
                                >
                                  {answerState.status === "loading"
                                    ? "正在读取下一页…"
                                    : "加载更多回答摘要"}
                                </button>
                              );
                            })()}

                          {selectedQuestion &&
                            thisAnswerState.status === "success" &&
                            thisAnswerState.cached && (
                              <p className="live-discovery-footnote">
                                本页来自问题发现缓存，未重复消耗额度。
                              </p>
                            )}
                        </div>
                      )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
    </section>
  );
}
