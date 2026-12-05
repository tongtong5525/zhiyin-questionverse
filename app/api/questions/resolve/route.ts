import type { NextRequest } from "next/server";
import {
  isQuestionId,
  normalizeQuestionText,
} from "@/lib/question-identity";
import {
  findOrCreateQuestion,
  validateStoredQuestion,
} from "@/lib/question-service";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isLiveSearchQueryValid } from "@/lib/zhihu-cli";

function fail(code: string, message: string, status: number) {
  return Response.json(
    { ok: false, error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as {
    q?: string;
    questionId?: string;
  } | null;
  const q = normalizeQuestionText(body?.q);
  const rawQuestionId = body?.questionId?.trim() ?? "";
  if (rawQuestionId && !isQuestionId(rawQuestionId)) {
    return fail("QUESTION_ID_MISMATCH", "questionId 格式无效。", 409);
  }

  if (!isLiveSearchQueryValid(q)) {
    return fail(
      "INVALID_QUERY",
      "请输入 2–100 个字的问题或关键词。",
      400,
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return fail(
      "DATABASE_UNAVAILABLE",
      "Supabase 服务端配置不可用。",
      503,
    );
  }

  try {
    if (rawQuestionId) {
      const validated = await validateStoredQuestion(supabase, {
        questionId: rawQuestionId,
        q,
      });
      if (!validated.ok) {
        return fail(
          validated.reason === "not-found"
            ? "QUESTION_NOT_FOUND"
            : "QUESTION_ID_MISMATCH",
          validated.reason === "not-found"
            ? "没有找到 questionId 对应的问题。"
            : "问题文本与 questionId 不匹配。",
          validated.reason === "not-found" ? 404 : 409,
        );
      }
      return Response.json(
        {
          ok: true,
          questionId: validated.question.id,
          slug: validated.question.slug,
          title: validated.question.title,
          created: false,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const stored = await findOrCreateQuestion(supabase, q);
    return Response.json(
      {
        ok: true,
        questionId: stored.question.id,
        slug: stored.question.slug,
        title: stored.question.title,
        created: stored.created,
      },
      {
        status: stored.created ? 201 : 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch {
    return fail(
      "DATABASE_ERROR",
      "暂时无法读取或创建当前问题。",
      500,
    );
  }
}
