import type { NextRequest } from "next/server";
import {
  buildLiveJourneyModel,
} from "@/lib/live-journey-model";
import {
  ZhihuSearchError,
  isLiveSearchQueryValid,
  searchZhihuLive,
} from "@/lib/zhihu-cli";
import { buildChronoTimeline } from "@/lib/time-machine-timeline";
import { buildTreaJourneyTopic } from "@/lib/trea-journey-topic";
import {
  isQuestionId,
  normalizeQuestionText,
} from "@/lib/question-identity";
import {
  findOrCreateQuestion,
  validateStoredQuestion,
} from "@/lib/question-service";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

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
  QUESTION_ID_MISMATCH: 409,
  QUESTION_ID_REQUIRED: 409,
};

function modelFromTimeline(
  timeline: ReturnType<typeof buildChronoTimeline>,
  question: string,
  sourceLabel?: string,
) {
  if (!timeline) {
    throw new Error("检索结果中没有带日期的可回查来源。");
  }
  return buildLiveJourneyModel({
    timeline,
    question,
    sourceLabel,
  });
}

export async function GET(request: NextRequest) {
  const requested = normalizeQuestionText(
    request.nextUrl.searchParams.get("q"),
  );
  const rawQuestionId =
    request.nextUrl.searchParams.get("questionId")?.trim() ?? "";
  const question = requested;

  if (!question) {
    return Response.json(
      {
        ok: false,
        error: {
          code: "QUESTION_ID_REQUIRED",
          message: "当前接口缺少可验证的问题文本，请从正式六阶段入口进入。",
        },
      },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (rawQuestionId && !isQuestionId(rawQuestionId)) {
    return Response.json(
      {
        ok: false,
        error: {
          code: "QUESTION_ID_MISMATCH",
          message: "questionId 格式无效。",
        },
      },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isLiveSearchQueryValid(question)) {
    return Response.json(
      {
        ok: false,
        error: {
          code: "INVALID_QUERY",
          message: "请输入 2–100 个字的问题或关键词。",
        },
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  let questionId: string | undefined;
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return Response.json(
      {
        ok: false,
        error: {
          code: "DATABASE_UNAVAILABLE",
          message: "Supabase 服务端配置不可用。",
        },
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    if (rawQuestionId) {
      const validated = await validateStoredQuestion(supabase, {
        questionId: rawQuestionId,
        q: question,
      });
      if (!validated.ok) {
        return Response.json(
          {
            ok: false,
            error: {
              code:
                validated.reason === "not-found"
                  ? "QUESTION_NOT_FOUND"
                  : "QUESTION_ID_MISMATCH",
              message:
                validated.reason === "not-found"
                  ? "没有找到 questionId 对应的问题。"
                  : "当前链接中的问题文本与 questionId 不一致。",
            },
          },
          {
            status: validated.reason === "not-found" ? 404 : 409,
            headers: { "Cache-Control": "no-store" },
          },
        );
      }
      questionId = validated.question.id;
    } else {
      const stored = await findOrCreateQuestion(supabase, question);
      questionId = stored.question.id;
    }
  } catch {
    return Response.json(
      {
        ok: false,
        error: {
          code: "DATABASE_ERROR",
          message: "暂时无法校验当前问题身份。",
        },
      },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const result = await searchZhihuLive(question, {
      refresh: request.nextUrl.searchParams.get("refresh") === "1",
    });
    const timeline = buildChronoTimeline(
      result.items,
      result.retrievedAt,
    );
    const model = modelFromTimeline(timeline, question);
    return Response.json(
      {
        ok: true,
        topic: {
          ...buildTreaJourneyTopic(model),
          questionId,
        },
        questionId,
        sourceLabel: model.sourceLabel,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof ZhihuSearchError
        ? error.message
        : error instanceof Error
          ? error.message
          : "当前话题的真实来源暂时不可用。";
    const code =
      error instanceof ZhihuSearchError ? error.code : "UPSTREAM_ERROR";
    return Response.json(
      {
        ok: false,
        error: {
          code,
          message,
          requestId:
            error instanceof ZhihuSearchError
              ? error.requestId
              : undefined,
          actionUrl:
            error instanceof ZhihuSearchError
              ? error.actionUrl
              : undefined,
        },
      },
      {
        status: statusByCode[code] ?? 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
