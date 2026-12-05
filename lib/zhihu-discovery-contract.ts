export type RawPaging = {
  IsEnd?: unknown;
  NextOffset?: unknown;
  Totals?: unknown;
};

function textOrNull(value: unknown) {
  if (typeof value !== "string") return null;
  return value.trim() ? value : null;
}

function integerOrNull(value: unknown) {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : Number.NaN;
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

export function normalizeQuestionUrlForRequest(value: string) {
  const trimmed = value.trim();
  try {
    const url = new URL(trimmed);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    if (!["zhihu.com", "www.zhihu.com"].includes(url.hostname.toLowerCase())) {
      return null;
    }
    if (!/^\/question\/\d+\/?$/.test(url.pathname)) return null;
    return trimmed;
  } catch {
    return null;
  }
}

export function normalizeAnswerUrl(value: string) {
  const trimmed = value.trim();
  try {
    const url = new URL(trimmed);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    const hostname = url.hostname.toLowerCase();
    const answerHost = ["zhihu.com", "www.zhihu.com"].includes(hostname);
    const articleHost = hostname === "zhuanlan.zhihu.com";
    if (
      (answerHost &&
        (/^\/answer\/\d+\/?$/.test(url.pathname) ||
          /^\/question\/\d+\/answer\/\d+\/?$/.test(url.pathname))) ||
      (articleHost && /^\/p\/\d+\/?$/.test(url.pathname))
    ) {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

export function questionUrlCacheKey(value: string) {
  const normalized = normalizeQuestionUrlForRequest(value);
  if (!normalized) return value.trim();
  const url = new URL(normalized);
  const questionId = url.pathname.match(/^\/question\/(\d+)\/?$/)?.[1] ?? "";
  return `https://www.zhihu.com/question/${questionId}`;
}

export function parseRecommendationItems(data: unknown) {
  const items =
    data && typeof data === "object" && "Items" in data
      ? (data as { Items?: unknown }).Items
      : undefined;

  if (!Array.isArray(items)) return [];

  return items.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const title = textOrNull((item as { Title?: unknown }).Title);
    const rawUrl = textOrNull((item as { Url?: unknown }).Url);
    const url = rawUrl ? normalizeQuestionUrlForRequest(rawUrl) : null;
    return title && url ? [{ Title: title, Url: url }] : [];
  });
}

export function parseAnswerItems(data: unknown) {
  const items =
    data && typeof data === "object" && "Items" in data
      ? (data as { Items?: unknown }).Items
      : undefined;

  if (!Array.isArray(items)) return [];

  return items.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const summary = textOrNull(record.Summary);
    const rawUrl = textOrNull(record.Url);
    const url = rawUrl ? normalizeAnswerUrl(rawUrl) : null;
    if (!summary || !url) return [];

    return [
      {
        ContentType: textOrNull(record.ContentType),
        ContentToken: textOrNull(record.ContentToken),
        Url: url,
        Summary: summary,
      },
    ];
  });
}

export function parsePaging(value: unknown) {
  const paging =
    value && typeof value === "object" ? (value as RawPaging) : {};
  const isEnd =
    typeof paging.IsEnd === "boolean"
      ? paging.IsEnd
      : null;
  const nextOffset = integerOrNull(paging.NextOffset);
  const totals = integerOrNull(paging.Totals);

  return {
    IsEnd: isEnd,
    NextOffset: nextOffset,
    Totals: totals,
    IsComplete:
      isEnd === true ||
      (isEnd === false && nextOffset !== null),
  };
}

export function questionDiscoveryLimitCode(
  remaining: number | null,
): "QUOTA_EXCEEDED" | "RATE_LIMIT" {
  return remaining !== null && remaining <= 0
    ? "QUOTA_EXCEEDED"
    : "RATE_LIMIT";
}

export function classifyDiscoveryHttpStatus({
  httpStatus,
  code,
}: {
  httpStatus: number;
  code: number | null;
}):
  | "AUTH_INVALID"
  | "RATE_LIMIT"
  | "INVALID_REQUEST"
  | "UPSTREAM_ERROR"
  | null {
  if (httpStatus === 401 || httpStatus === 403 || code === 20001) {
    return "AUTH_INVALID";
  }
  if (httpStatus === 429 || code === 30001) {
    return "RATE_LIMIT";
  }
  if (code === 10001) {
    return "INVALID_REQUEST";
  }
  if (httpStatus >= 500 || (code !== null && code !== 0)) {
    return "UPSTREAM_ERROR";
  }
  return null;
}

export function classifyDiscoveryFetchError(name?: string) {
  return name === "TimeoutError" || name === "AbortError"
    ? ("TIMEOUT" as const)
    : ("NETWORK_ERROR" as const);
}
