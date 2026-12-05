import type { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type {
  FollowApiResponse,
  FollowStatus,
  ServerFollow,
} from "@/lib/follow-types";
import { VISITOR_HEADER } from "@/lib/follow-types";
import { getFollowActivity } from "@/lib/follow-activity";
import { isQuestionId } from "@/lib/question-identity";
import { findStoredQuestion } from "@/lib/question-service";
import { checkQuestionSnapshot } from "@/lib/snapshot-service";

const visitorPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type FollowRow = {
  followed_at: string;
  last_checked_at: string | null;
  last_snapshot_id: string | null;
  status: FollowStatus;
  questions:
    | {
        id: string;
        slug: string;
        title: string;
        summary: string;
        category: string;
      }
    | {
        id: string;
        slug: string;
        title: string;
        summary: string;
        category: string;
      }[]
    | null;
};

function fail(
  code: Exclude<FollowApiResponse, { ok: true }>["error"]["code"],
  message: string,
) {
  return Response.json(
    { ok: false, error: { code, message } } satisfies FollowApiResponse,
    { status: code === "QUESTION_NOT_FOUND" ? 404 : 500 },
  );
}

async function normalizeRows(rows: FollowRow[]): Promise<ServerFollow[]> {
  const records = rows.flatMap((row) => {
    const question = Array.isArray(row.questions)
      ? row.questions[0]
      : row.questions;

    if (!question) {
      return [];
    }

    return [
      {
        questionId: question.id,
        slug: question.slug,
        title: question.title,
        summary: question.summary,
        category: question.category || "未分类",
        followedAt: row.followed_at,
        lastCheckedAt: row.last_checked_at,
        snapshotId: row.last_snapshot_id,
        status: row.status,
      },
    ];
  });

  return Promise.all(
    records.map(async (record) => {
      try {
        const activity = await getFollowActivity({
          snapshotId: record.snapshotId,
          status: record.status,
        });
        return { ...record, ...activity };
      } catch {
        return {
          ...record,
          updatedAt: null,
          update: null,
          checkErrorCode: "ACTIVITY_UNAVAILABLE",
        };
      }
    }),
  );
}

function getVisitorId(request: NextRequest) {
  const visitorId = request.headers.get(VISITOR_HEADER)?.trim() ?? "";
  return visitorPattern.test(visitorId) ? visitorId : null;
}

export async function GET(request: NextRequest) {
  const visitorId = getVisitorId(request);
  if (!visitorId) {
    return fail("INVALID_VISITOR", "匿名访客标识无效。");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return fail("DATABASE_UNAVAILABLE", "Supabase 服务端配置尚未就绪。");
  }

  const { data, error } = await supabase
    .from("follows")
    .select(
      "followed_at,last_checked_at,last_snapshot_id,status,questions!inner(id,slug,title,summary,category)",
    )
    .eq("visitor_id", visitorId)
    .order("followed_at", { ascending: false });

  if (error) {
    return fail("DATABASE_ERROR", "暂时无法读取关注列表。");
  }

  return Response.json(
    {
      ok: true,
      follows: await normalizeRows((data ?? []) as unknown as FollowRow[]),
    } satisfies FollowApiResponse,
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const visitorId = getVisitorId(request);
  if (!visitorId) {
    return fail("INVALID_VISITOR", "匿名访客标识无效。");
  }

  const body = (await request.json().catch(() => null)) as {
    action?: string;
    slug?: string;
    questionId?: string;
  } | null;
  const action = body?.action;
  const slug = body?.slug?.trim();
  const rawQuestionId = body?.questionId?.trim();

  if (!slug || !["follow", "unfollow", "check"].includes(action ?? "")) {
    return fail("QUESTION_NOT_FOUND", "关注操作参数无效。");
  }
  if (rawQuestionId && !isQuestionId(rawQuestionId)) {
    return fail("QUESTION_NOT_FOUND", "questionId 格式无效。");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return fail("DATABASE_UNAVAILABLE", "Supabase 服务端配置尚未就绪。");
  }

  let question;
  try {
    question = await findStoredQuestion(
      supabase,
      rawQuestionId ? { questionId: rawQuestionId } : { slug },
    );
  } catch {
    return fail("DATABASE_ERROR", "暂时无法读取问题信息。");
  }

  if (!question || question.slug !== slug) {
    return fail("QUESTION_NOT_FOUND", "这个问题尚未收录。");
  }

  if (action === "unfollow") {
    const { error } = await supabase
      .from("follows")
      .delete()
      .eq("visitor_id", visitorId)
      .eq("question_id", question.id);

    if (error) {
      return fail("DATABASE_ERROR", "暂时无法取消关注。");
    }
    return listFollows(supabase, visitorId);
  }

  let lastCheck: Extract<FollowApiResponse, { ok: true }>["lastCheck"];

  if (action === "follow") {
    const now = new Date().toISOString();
    const { error } = await supabase.from("follows").upsert(
      {
        visitor_id: visitorId,
        question_id: question.id,
        followed_at: now,
        last_checked_at: now,
        status: "up_to_date",
      },
      { onConflict: "visitor_id,question_id" },
    );

    if (error) {
      return fail("DATABASE_ERROR", "暂时无法保存关注。");
    }
  } else {
    const result = await checkQuestionSnapshot(supabase, question);
    const { error } = await supabase
      .from("follows")
      .update({
        last_checked_at: new Date().toISOString(),
        status: result.status,
        last_snapshot_id: result.snapshotId,
      })
      .eq("visitor_id", visitorId)
      .eq("question_id", question.id);

    if (error) {
      return fail("DATABASE_ERROR", "暂时无法更新检查时间。");
    }

    lastCheck = {
      slug: question.slug,
      status: result.status,
      newSourceCount: result.newSourceCount,
      changedSourceCount: result.changedSourceCount,
      removedSourceCount: result.removedSourceCount,
      errorCode: result.errorCode,
    };
  }

  return listFollows(supabase, visitorId, lastCheck);
}

async function listFollows(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  visitorId: string,
  lastCheck?: Extract<FollowApiResponse, { ok: true }>["lastCheck"],
) {
  const { data, error } = await supabase
    .from("follows")
    .select(
      "followed_at,last_checked_at,last_snapshot_id,status,questions!inner(id,slug,title,summary,category)",
    )
    .eq("visitor_id", visitorId)
    .order("followed_at", { ascending: false });

  if (error) {
    return fail("DATABASE_ERROR", "操作已执行，但暂时无法刷新关注列表。");
  }

  return Response.json(
    {
      ok: true,
      follows: await normalizeRows((data ?? []) as unknown as FollowRow[]),
      lastCheck,
    } satisfies FollowApiResponse,
    { headers: { "Cache-Control": "no-store" } },
  );
}
