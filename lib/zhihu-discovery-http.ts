import type { ZhihuDiscoveryFailure } from "./zhihu-discovery-types";
import {
  ZhihuDiscoveryError,
} from "./zhihu-discovery";

const statusByCode: Record<string, number> = {
  INVALID_QUERY: 400,
  INVALID_QUESTION_URL: 400,
  INVALID_OFFSET: 400,
  INVALID_LIMIT: 400,
  AUTH_REQUIRED: 401,
  AUTH_INVALID: 401,
  RATE_LIMIT: 429,
  QUOTA_EXCEEDED: 429,
  NETWORK_ERROR: 502,
  TIMEOUT: 504,
  EMPTY_RESULTS: 404,
  UPSTREAM_ERROR: 502,
};

export function zhihuDiscoveryFailure(error: unknown) {
  const normalized =
    error instanceof ZhihuDiscoveryError
      ? error
      : new ZhihuDiscoveryError(
          "UPSTREAM_ERROR",
          "问题发现时发生未知错误，请稍后手动重试。",
        );

  return Response.json(
    {
      ok: false,
      error: {
        code: normalized.code,
        message: normalized.message,
        requestId: normalized.requestId,
        quotaRemaining: normalized.quotaRemaining,
      },
    } satisfies ZhihuDiscoveryFailure,
    {
      status: statusByCode[normalized.code] ?? 500,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
