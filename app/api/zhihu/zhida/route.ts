import type { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { zhidaFailure, zhidaService, ZhidaError } from "@/lib/zhida-service";
import { ZHIDA_MODELS, type ZhidaModel } from "@/lib/zhida-types";

export const maxDuration = 120;

const statusByCode: Record<string, number> = {
  INVALID_PARAMETERS: 400,
  AUTH_REQUIRED: 401,
  AUTH_INVALID: 401,
  QUOTA_EXCEEDED: 429,
  QUOTA_CHECK_FAILED: 503,
  RATE_LIMIT: 429,
  NETWORK_ERROR: 502,
  TIMEOUT: 504,
  UPSTREAM_ERROR: 502,
  UPSTREAM_INVALID_REQUEST: 502,
  STREAM_ERROR: 502,
  STREAM_INCOMPLETE: 502,
  EMPTY_RESPONSE: 502,
  GENERATION_IN_PROGRESS: 409,
  CANCELLED: 499,
};

type RequestBody = {
  query?: unknown;
  model?: unknown;
  questionId?: unknown;
};

function jsonFailure(error: unknown, requestId: string) {
  const failure = zhidaFailure(error, requestId);
  return Response.json(failure, {
    status:
      error instanceof ZhidaError
        ? (statusByCode[error.code] ?? 500)
        : 500,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest) {
  const requestId = randomUUID();
  let body: RequestBody;

  try {
    body = (await request.json()) as RequestBody;
  } catch {
    return jsonFailure(
      new ZhidaError("INVALID_PARAMETERS", "请求体必须是合法 JSON。", {
        requestId,
      }),
      requestId,
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonFailure(
      new ZhidaError("INVALID_PARAMETERS", "请求体格式无效。", {
        requestId,
      }),
      requestId,
    );
  }

  const allowedKeys = new Set(["query", "model", "questionId"]);
  if (Object.keys(body).some((key) => !allowedKeys.has(key))) {
    return jsonFailure(
      new ZhidaError(
        "INVALID_PARAMETERS",
        "请求只接受 query、model 和可选 questionId。",
        { requestId },
      ),
      requestId,
    );
  }

  if (typeof body.query !== "string") {
    return jsonFailure(
      new ZhidaError("INVALID_PARAMETERS", "query 必须是文本。", {
        requestId,
      }),
      requestId,
    );
  }

  const model =
    body.model === undefined ? "zhida-agent" : body.model;
  if (
    typeof model !== "string" ||
    !(ZHIDA_MODELS as readonly string[]).includes(model)
  ) {
    return jsonFailure(
      new ZhidaError(
        "INVALID_PARAMETERS",
        "model 必须是 zhida-fast-1p5、zhida-thinking-1p5 或 zhida-agent。",
        { requestId },
      ),
      requestId,
    );
  }

  if (
    body.questionId !== undefined &&
    (typeof body.questionId !== "string" ||
      body.questionId.length > 64)
  ) {
    return jsonFailure(
      new ZhidaError("INVALID_PARAMETERS", "questionId 格式无效。", {
        requestId,
      }),
      requestId,
    );
  }

  try {
    const result = await zhidaService.stream({
      query: body.query,
      model: model as ZhidaModel,
      signal: request.signal,
    });

    return new Response(result.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
        "X-Request-Id": requestId,
      },
    });
  } catch (error) {
    return jsonFailure(error, requestId);
  }
}
