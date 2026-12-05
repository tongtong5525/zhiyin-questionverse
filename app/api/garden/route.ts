import type { NextRequest } from "next/server";
import { VISITOR_HEADER } from "@/lib/follow-types";
import {
  GardenServiceError,
  getGardenState,
} from "@/lib/garden-service";
import type {
  GardenApiError,
  GardenStateResponse,
} from "@/lib/garden-types";
import { isQuestionId } from "@/lib/question-identity";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

function fail(
  code: GardenApiError["code"],
  message: string,
  status: number,
) {
  return Response.json(
    { ok: false, error: { code, message } } satisfies GardenStateResponse,
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export async function GET(request: NextRequest) {
  const visitorId =
    request.headers.get(VISITOR_HEADER)?.trim() ?? "";
  if (!isQuestionId(visitorId)) {
    return fail("INVALID_VISITOR", "匿名访客标识无效。", 400);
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
    const state = await getGardenState(supabase, visitorId);
    return Response.json(
      { ok: true, ...state } satisfies GardenStateResponse,
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof GardenServiceError) {
      return fail(error.code, error.message, 500);
    }
    return fail(
      "DATABASE_ERROR",
      "暂时无法读取庭院状态。",
      500,
    );
  }
}
