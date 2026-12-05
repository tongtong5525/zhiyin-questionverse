import type { NextRequest } from "next/server";
import type { HotTopicsResponse } from "@/lib/hot-types";
import { ZhihuHotError, fetchHotTopics } from "@/lib/zhihu-hot";

const statusByCode: Record<string, number> = {
  CLI_UNAVAILABLE: 503,
  CLI_BLOCKED: 503,
  AUTH_REQUIRED: 401,
  AUTH_INVALID: 401,
  RATE_LIMIT: 429,
  QUOTA_EXCEEDED: 429,
  NETWORK_ERROR: 502,
  TIMEOUT: 504,
  UPSTREAM_ERROR: 502,
};

export async function GET(request: NextRequest) {
  try {
    return Response.json(
      await fetchHotTopics(
        request.nextUrl.searchParams.get("refresh") === "1",
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const hotError =
      error instanceof ZhihuHotError
        ? error
        : new ZhihuHotError("UPSTREAM_ERROR", "知乎热榜读取失败。");

    return Response.json(
      {
        ok: false,
        error: {
          code: hotError.code,
          message: hotError.message,
          actionUrl: hotError.actionUrl,
        },
      } satisfies HotTopicsResponse,
      {
        status: statusByCode[hotError.code] ?? 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
