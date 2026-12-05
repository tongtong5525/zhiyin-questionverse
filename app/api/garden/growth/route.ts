import type { NextRequest } from "next/server";
import { VISITOR_HEADER } from "@/lib/follow-types";
import {
  claimGardenGrowth,
  GardenServiceError,
} from "@/lib/garden-service";
import type {
  GardenApiError,
  GardenGrowthResponse,
} from "@/lib/garden-types";
import { isQuestionId } from "@/lib/question-identity";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

function fail(
  code: GardenApiError["code"],
  message: string,
  status: number,
) {
  return Response.json(
    { ok: false, error: { code, message } } satisfies GardenGrowthResponse,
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
    completionId?: string;
  } | null;
  const completionId = body?.completionId?.trim();
  if (!isQuestionId(completionId)) {
    return fail("INVALID_COMPLETION", "完成记录标识无效。", 400);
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
    const result = await claimGardenGrowth(
      supabase,
      visitorId,
      completionId!,
    );
    return Response.json(
      { ok: true, ...result } satisfies GardenGrowthResponse,
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof GardenServiceError) {
      return fail(
        error.code,
        error.message,
        error.code === "COMPLETION_NOT_FOUND" ? 404 : 500,
      );
    }
    return fail(
      "DATABASE_ERROR",
      "暂时无法认领这次成长动画。",
      500,
    );
  }
}
