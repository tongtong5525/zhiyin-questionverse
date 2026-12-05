import type { NextRequest } from "next/server";
import { VISITOR_HEADER } from "@/lib/follow-types";
import {
  isQuestionId,
  normalizeQuestionText,
} from "@/lib/question-identity";
import {
  findOrCreateQuestion,
  validateStoredQuestion,
} from "@/lib/question-service";
import { checkQuestionSnapshot } from "@/lib/snapshot-service";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isLiveSearchQueryValid } from "@/lib/zhihu-cli";

const visitorPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(code: string, message: string, status = 500) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

export async function POST(request: NextRequest) {
  const visitorId = request.headers.get(VISITOR_HEADER)?.trim() ?? "";
  if (!visitorPattern.test(visitorId)) {
    return fail("INVALID_VISITOR", "匿名访客标识无效。", 400);
  }

  const body = (await request.json().catch(() => null)) as {
    query?: string;
    questionId?: string;
  } | null;
  const query = normalizeQuestionText(body?.query);
  const rawQuestionId = body?.questionId?.trim() ?? "";

  if (rawQuestionId && !isQuestionId(rawQuestionId)) {
    return fail("QUESTION_ID_MISMATCH", "questionId 格式无效。", 409);
  }

  if (!isLiveSearchQueryValid(query)) {
    return fail("INVALID_QUERY", "请输入 2–100 个字的问题。", 400);
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return fail("DATABASE_UNAVAILABLE", "Supabase 服务端配置不可用。", 503);
  }

  let storedQuestion;
  try {
    if (rawQuestionId) {
      const validated = await validateStoredQuestion(supabase, {
        questionId: rawQuestionId,
        q: query,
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
      storedQuestion = validated.question;
    } else {
      storedQuestion = (await findOrCreateQuestion(supabase, query)).question;
    }
  } catch {
    return fail("DATABASE_ERROR", "暂时无法读取或创建实时问题。");
  }
  const question = storedQuestion;

  const { data: existingFollow, error: existingError } = await supabase
    .from("follows")
    .select("last_snapshot_id")
    .eq("visitor_id", visitorId)
    .eq("question_id", question.id)
    .maybeSingle();

  if (existingError) {
    return fail("DATABASE_ERROR", "暂时无法读取关注状态。");
  }

  if (existingFollow) {
    return Response.json({
      ok: true,
      questionId: question.id,
      slug: question.slug,
      title: question.title,
      snapshotId: existingFollow.last_snapshot_id,
      alreadyFollowing: true,
    });
  }

  let snapshot;
  try {
    snapshot = await checkQuestionSnapshot(supabase, question);
  } catch {
    return fail("DATABASE_ERROR", "问题已创建，但当前快照保存失败。");
  }
  const now = new Date().toISOString();
  const { error: followError } = await supabase.from("follows").insert({
    visitor_id: visitorId,
    question_id: question.id,
    followed_at: now,
    last_checked_at: now,
    last_snapshot_id: snapshot.snapshotId,
    status: snapshot.status,
  });

  if (followError) {
    return fail("DATABASE_ERROR", "快照已建立，但关注没有保存。");
  }

  return Response.json({
    ok: true,
    questionId: question.id,
    slug: question.slug,
    title: question.title,
    snapshotId: snapshot.snapshotId,
    alreadyFollowing: false,
  });
}
