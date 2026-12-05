import type { NextRequest } from "next/server";
import type { LiveSearchFailure } from "@/lib/live-search-types";
import {
  ZhihuSearchError,
  isLiveSearchQueryValid,
  searchZhihuLive,
  searchZhihuWithKnowledgeLive,
} from "@/lib/zhihu-cli";
import { normalizeQuestionText } from "@/lib/question-identity";

const statusByCode: Record<string, number> = {
  INVALID_QUERY: 400,
  CLI_UNAVAILABLE: 503,
  CLI_BLOCKED: 503,
  AUTH_REQUIRED: 401,
  AUTH_INVALID: 401,
  RATE_LIMIT: 429,
  QUOTA_EXCEEDED: 429,
  NETWORK_ERROR: 502,
  TIMEOUT: 504,
  EMPTY_RESULTS: 404,
  UPSTREAM_ERROR: 502,
};

function failure(
  query: string,
  code: LiveSearchFailure["error"]["code"],
  message: string,
  extra: Pick<LiveSearchFailure["error"], "actionUrl" | "requestId"> = {},
) {
  return Response.json(
    {
      ok: false,
      query,
      error: { code, message, ...extra },
    } satisfies LiveSearchFailure,
    {
      status: statusByCode[code] ?? 500,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export async function GET(request: NextRequest) {
  const query = normalizeQuestionText(
    request.nextUrl.searchParams.get("q"),
  );

  if (!isLiveSearchQueryValid(query)) {
    return failure(
      query,
      "INVALID_QUERY",
      "请输入 2–100 个字的问题或关键词。",
    );
  }

  try {
    const expand = request.nextUrl.searchParams.get("expand") === "1";
    const options = {
      refresh: request.nextUrl.searchParams.get("refresh") === "1",
    };
    const result = expand
      ? await searchZhihuWithKnowledgeLive(query, options)
      : await searchZhihuLive(query, options);

    return Response.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ZhihuSearchError) {
      return failure(query, error.code, error.message, {
        actionUrl: error.actionUrl,
        requestId: error.requestId,
      });
    }

    return failure(
      query,
      "UPSTREAM_ERROR",
      "搜索时发生未知错误，请稍后重试。",
    );
  }
}
