import type { NextRequest } from "next/server";
import { VISITOR_HEADER } from "@/lib/follow-types";
import {
  completeGardenExploration,
  GardenServiceError,
} from "@/lib/garden-service";
import type {
  GardenApiError,
  GardenCompletionResponse,
} from "@/lib/garden-types";
import {
  isQuestionId,
  normalizeQuestionText,
} from "@/lib/question-identity";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isLiveSearchQueryValid } from "@/lib/zhihu-cli";

function fail(
  code: GardenApiError["code"],
  message: string,
  status: number,
) {
  return Response.json(
    {
      ok: false,
      error: { code, message },
    } satisfies GardenCompletionResponse,
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export async function POST(request: NextRequest) {
  const visitorId =
    request.headers.get(VISITOR_HEADER)?.trim() ?? "";
  if (!isQuestionId(visitorId)) {
    return fail("INVALID_VISITOR", "匿名访客标识无效。", 400);
  }

  const body = (await request.json().catch(() => null)) as {
    q?: string;
    questionId?: string;
    runId?: string;
  } | null;
  const question = normalizeQuestionText(body?.q);
  const runId = body?.runId?.trim();
  const rawQuestionId = body?.questionId?.trim() ?? "";

  if (!isLiveSearchQueryValid(question)) {
    return fail("INVALID_QUERY", "问题文本无效。", 400);
  }
  if (!isQuestionId(runId)) {
    return fail("INVALID_RUN", "探索会话标识无效。", 400);
  }
  if (rawQuestionId && !isQuestionId(rawQuestionId)) {
    return fail("QUESTION_ID_MISMATCH", "questionId 格式无效。", 409);
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return fail(
      "DATABASE_UNAVAILABLE",
      "Supabase 服务端配置尚未就绪。",
      503,
    );
  }

  try {
    const result = await completeGardenExploration(supabase, {
      visitorId,
      runId: runId!,
      question,
      questionId: rawQuestionId || undefined,
    });
    return Response.json(
      { ok: true, ...result } satisfies GardenCompletionResponse,
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof GardenServiceError) {
      const status =
        error.code === "QUESTION_NOT_FOUND"
          ? 404
          : error.code === "QUESTION_ID_MISMATCH"
            ? 409
            : 500;
      return fail(error.code, error.message, status);
    }
    return fail(
      "DATABASE_ERROR",
      "本次完整探索暂时没有保存。",
      500,
    );
  }
}
