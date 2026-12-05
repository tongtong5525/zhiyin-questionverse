import "server-only";

import {
  classifyDiscoveryFetchError,
  parseAnswerItems,
  parsePaging,
  parseRecommendationItems,
  normalizeQuestionUrlForRequest,
  questionDiscoveryLimitCode,
  questionUrlCacheKey,
} from "./zhihu-discovery-contract";
import type {
  ZhihuDiscoveryErrorCode,
  ZhihuQuestionAnswersSuccess,
  ZhihuQuestionDiscoveryQuota,
  ZhihuQuestionDiscoveryQuotaSuccess,
  ZhihuQuestionRecommendationSuccess,
} from "./zhihu-discovery-types";
import { normalizeQuestionText } from "./question-identity";
import { TtlInflightCache } from "./ttl-inflight-cache";

const API_ROOT = "https://developer.zhihu.com";
const RECOMMENDATION_TTL_MS = 30 * 60 * 1000;
const ANSWERS_TTL_MS = 15 * 60 * 1000;
const QUOTA_TTL_MS = 15 * 1000;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_QUERY_LENGTH = 100;

type RawEnvelope = {
  Code?: unknown;
  Message?: unknown;
  RequestId?: unknown;
  Data?: unknown;
  ok?: boolean;
  error?: {
    code?: unknown;
    message?: unknown;
    action_url?: unknown;
  };
};

export class ZhihuDiscoveryError extends Error {
  code: ZhihuDiscoveryErrorCode;
  requestId?: string;
  quotaRemaining?: number | null;

  constructor(
    code: ZhihuDiscoveryErrorCode,
    message: string,
    options: {
      requestId?: string;
      quotaRemaining?: number | null;
    } = {},
  ) {
    super(message);
    this.name = "ZhihuDiscoveryError";
    this.code = code;
    this.requestId = options.requestId;
    this.quotaRemaining = options.quotaRemaining;
  }
}

const recommendationCache = new TtlInflightCache<
  Omit<ZhihuQuestionRecommendationSuccess, "meta"> & {
    meta: Omit<ZhihuQuestionRecommendationSuccess["meta"], "cached">;
  }
>(40);

const answersCache = new TtlInflightCache<
  Omit<ZhihuQuestionAnswersSuccess, "meta"> & {
    meta: Omit<ZhihuQuestionAnswersSuccess["meta"], "cached">;
  }
>(80);

const quotaCache = new TtlInflightCache<
  Omit<ZhihuQuestionDiscoveryQuotaSuccess, "meta"> & {
    meta: Omit<ZhihuQuestionDiscoveryQuotaSuccess["meta"], "cached">;
  }
>(4);

function requiredCredential() {
  const credential = process.env.ZHIHU_ACCESS_SECRET?.trim();
  if (!credential) {
    throw new ZhihuDiscoveryError(
      "AUTH_REQUIRED",
      "当前服务端没有可用的知乎 Access Secret，问题发现能力暂时不可用。",
    );
  }
  return credential;
}

function integerOrNull(value: unknown) {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : Number.NaN;
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function requestIdFrom(payload: RawEnvelope | undefined) {
  return typeof payload?.RequestId === "string"
    ? payload.RequestId
    : undefined;
}

function messageFrom(payload: RawEnvelope | undefined, fallback: string) {
  return typeof payload?.Message === "string" && payload.Message.trim()
    ? payload.Message
    : typeof payload?.error?.message === "string" &&
        payload.error.message.trim()
      ? payload.error.message
      : fallback;
}

function codeFrom(payload: RawEnvelope | undefined) {
  return integerOrNull(payload?.Code);
}

function classifyFetchError(error: unknown): ZhihuDiscoveryError {
  if (error instanceof ZhihuDiscoveryError) return error;
  const candidate = error as { name?: string; code?: string };
  if (classifyDiscoveryFetchError(candidate.name) === "TIMEOUT") {
    return new ZhihuDiscoveryError(
      "TIMEOUT",
      "知乎问题发现接口超时，本次请求没有自动重试。",
    );
  }
  return new ZhihuDiscoveryError(
    "NETWORK_ERROR",
    "无法连接知乎问题发现接口，请检查网络后手动重试。",
  );
}

async function rawRequest(
  pathname: string,
  params: Record<string, string>,
  checkQuotaOnLimit: boolean,
) {
  const credential = requiredCredential();
  const url = new URL(pathname, API_ROOT);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${credential}`,
        "X-Request-Timestamp": String(Math.floor(Date.now() / 1000)),
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw classifyFetchError(error);
  }

  const body = await response.text();
  let payload: RawEnvelope | undefined;
  try {
    payload = body ? (JSON.parse(body) as RawEnvelope) : undefined;
  } catch {
    throw new ZhihuDiscoveryError(
      "UPSTREAM_ERROR",
      "知乎问题发现接口返回了无法解析的数据。",
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new ZhihuDiscoveryError(
      "AUTH_INVALID",
      "知乎问题发现接口鉴权失败，请更新服务端 Access Secret。",
      { requestId: requestIdFrom(payload) },
    );
  }

  const code = codeFrom(payload);
  if (response.status === 429 || code === 30001) {
    if (checkQuotaOnLimit) {
      let remaining: number | null = null;
      try {
        remaining = (await getQuestionDiscoveryQuota()).quota.RemainingQuota;
      } catch {
        // Keep the limit classification distinct even if quota lookup fails.
      }

      if (questionDiscoveryLimitCode(remaining) === "QUOTA_EXCEEDED") {
        throw new ZhihuDiscoveryError(
          "QUOTA_EXCEEDED",
          "今日问题发现额度已用完；问题推荐与回答摘要共用这一额度。",
          {
            requestId: requestIdFrom(payload),
            quotaRemaining: remaining,
          },
        );
      }

      throw new ZhihuDiscoveryError(
        "RATE_LIMIT",
        remaining === null
          ? "问题发现请求受限，剩余额度暂时无法确认。本页不会自动重试。"
          : "问题发现请求过于频繁；额度仍有余量，请稍后手动重试。",
        {
          requestId: requestIdFrom(payload),
          quotaRemaining: remaining,
        },
      );
    }

    throw new ZhihuDiscoveryError(
      "RATE_LIMIT",
      "问题发现请求受限，请稍后手动重试。",
      {
        requestId: requestIdFrom(payload),
        quotaRemaining: null,
      },
    );
  }

  if (code === 20001) {
    throw new ZhihuDiscoveryError(
      "AUTH_INVALID",
      "知乎问题发现接口鉴权失败，请更新服务端 Access Secret。",
      { requestId: requestIdFrom(payload) },
    );
  }

  if (code === 10001) {
    throw new ZhihuDiscoveryError(
      "UPSTREAM_ERROR",
      messageFrom(payload, "知乎问题发现接口不接受当前参数。"),
      { requestId: requestIdFrom(payload) },
    );
  }

  if (!response.ok || (code !== null && code !== 0)) {
    throw new ZhihuDiscoveryError(
      "UPSTREAM_ERROR",
      messageFrom(payload, "知乎问题发现服务暂时不可用。"),
      { requestId: requestIdFrom(payload) },
    );
  }

  return payload;
}

export async function getQuestionDiscoveryQuota() {
  const cachedResult = await quotaCache.getOrLoad(
    "question_discovery",
    QUOTA_TTL_MS,
    async () => {
      const payload = await rawRequest(
        "/api/v1/quota",
        { APIIDs: "question_discovery" },
        false,
      );
      const data = Array.isArray(payload?.Data) ? payload.Data : [];
      const record = data.find(
        (item) =>
          item &&
          typeof item === "object" &&
          (item as { APIID?: unknown }).APIID === "question_discovery",
      ) as Record<string, unknown> | undefined;
      if (!record) {
        throw new ZhihuDiscoveryError(
          "UPSTREAM_ERROR",
          "额度接口没有返回 question_discovery 项。",
          { requestId: requestIdFrom(payload) },
        );
      }

      const quota: ZhihuQuestionDiscoveryQuota = {
        APIID: "question_discovery",
        APIName:
          typeof record.APIName === "string"
            ? record.APIName
            : "问题发现",
        TotalQuota: integerOrNull(record.TotalQuota),
        TotalUsed: integerOrNull(record.TotalUsed),
        RemainingQuota: integerOrNull(record.RemainingQuota),
      };
      const retrievedAt = new Date().toISOString();
      return {
        ok: true as const,
        retrievedAt,
        quota,
        meta: { provider: "zhihu" as const },
      };
    },
  );

  return {
    ...cachedResult.value,
    meta: { cached: cachedResult.cached },
  };
}

export async function fetchZhihuQuestionRecommendations({
  query: rawQuery,
  count = 5,
}: {
  query: string;
  count?: number;
}) {
  const query = normalizeQuestionText(rawQuery);
  if (query.length < 2 || query.length > MAX_QUERY_LENGTH) {
    throw new ZhihuDiscoveryError(
      "INVALID_QUERY",
      `请输入 2–${MAX_QUERY_LENGTH} 个字的问题或关键词。`,
    );
  }
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    throw new ZhihuDiscoveryError(
      "INVALID_QUERY",
      "问题推荐 Count 必须是 1–20 的整数。",
    );
  }

  const cacheKey = `${query.toLocaleLowerCase("zh-CN")}|${count}`;
  const result = await recommendationCache.getOrLoad(
    cacheKey,
    RECOMMENDATION_TTL_MS,
    async () => {
      const payload = await rawRequest(
        "/api/v1/user/question_recommendations",
        { Query: query, Count: String(count) },
        true,
      );
      const items = parseRecommendationItems(payload?.Data);
      return {
        ok: true as const,
        query,
        retrievedAt: new Date().toISOString(),
        quotaGroup: "question_discovery" as const,
        items,
        meta: {
          count: items.length,
          provider: "zhihu" as const,
        },
      };
    },
  );

  return {
    ...result.value,
    meta: { ...result.value.meta, cached: result.cached },
  };
}

export async function fetchZhihuQuestionAnswers({
  questionUrl: rawQuestionUrl,
  offset = 0,
  limit = 10,
}: {
  questionUrl: string;
  offset?: number;
  limit?: number;
}) {
  const questionUrl = normalizeQuestionUrlForRequest(rawQuestionUrl);
  if (!questionUrl) {
    throw new ZhihuDiscoveryError(
      "INVALID_QUESTION_URL",
      "需要完整的知乎问题链接，例如 https://www.zhihu.com/question/123。",
    );
  }
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new ZhihuDiscoveryError(
      "INVALID_OFFSET",
      "回答摘要 Offset 必须是非负整数。",
    );
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    throw new ZhihuDiscoveryError(
      "INVALID_LIMIT",
      "回答摘要 Limit 必须是 1–50 的整数。",
    );
  }

  const cacheKey = `${questionUrlCacheKey(questionUrl)}|${offset}|${limit}`;
  const result = await answersCache.getOrLoad(
    cacheKey,
    ANSWERS_TTL_MS,
    async () => {
      const payload = await rawRequest(
        "/api/v1/content/question_answers",
        {
          QuestionUrl: questionUrl,
          Offset: String(offset),
          Limit: String(limit),
        },
        true,
      );
      const data =
        payload?.Data && typeof payload.Data === "object"
          ? (payload.Data as Record<string, unknown>)
          : {};
      const items = parseAnswerItems(data);
      const paging = parsePaging(data.Paging);
      return {
        ok: true as const,
        questionUrl,
        retrievedAt: new Date().toISOString(),
        quotaGroup: "question_discovery" as const,
        items,
        paging,
        meta: {
          count: items.length,
          provider: "zhihu" as const,
        },
      };
    },
  );

  return {
    ...result.value,
    meta: { ...result.value.meta, cached: result.cached },
  };
}

export function resetZhihuDiscoveryCachesForTests() {
  recommendationCache.clear();
  answersCache.clear();
  quotaCache.clear();
}
