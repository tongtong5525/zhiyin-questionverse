import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { FollowStatus } from "./follow-types";
import { parsePublishedDate } from "./published-date";
import {
  buildSnapshotIdentity,
  sourceContentFingerprint,
} from "./snapshot-identity";
import { buildPersistedSourceRow } from "./snapshot-source-mapping";
import { ZhihuSearchError, searchZhihuLive } from "./zhihu-cli";

type QuestionRecord = {
  id: string;
  title: string;
  slug: string;
};

type SnapshotResult = {
  status: FollowStatus;
  snapshotId: string | null;
  newSourceCount: number;
  changedSourceCount: number;
  removedSourceCount: number;
  comparedToSnapshotId: string | null;
  errorCode?: string;
};

type SourceRow = {
  id: string;
  url: string;
};

async function recordFailedCheck(
  supabase: SupabaseClient,
  question: QuestionRecord,
  error: unknown,
): Promise<SnapshotResult> {
  const code =
    error instanceof ZhihuSearchError ? error.code : "UPSTREAM_ERROR";
  const message =
    error instanceof Error ? error.message : "检索失败，原因未知。";

  const { data, error: insertError } = await supabase
    .from("snapshots")
    .insert({
      question_id: question.id,
      status: "failed",
      error_code: code,
      error_message: message,
      retrieved_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (insertError) {
    throw new Error("检查失败，且无法保存失败快照。");
  }

  return {
    status: "check_failed",
    snapshotId: data.id,
    newSourceCount: 0,
    changedSourceCount: 0,
    removedSourceCount: 0,
    comparedToSnapshotId: null,
    errorCode: code,
  };
}

export async function checkQuestionSnapshot(
  supabase: SupabaseClient,
  question: QuestionRecord,
): Promise<SnapshotResult> {
  const { data: previousSnapshot, error: previousError } = await supabase
    .from("snapshots")
    .select("id")
    .eq("question_id", question.id)
    .eq("status", "success")
    .order("retrieved_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (previousError) {
    throw new Error("无法读取上一次成功快照。");
  }

  let searchResult;
  try {
    searchResult = await searchZhihuLive(question.title);
  } catch (error) {
    return recordFailedCheck(supabase, question, error);
  }

  const now = new Date().toISOString();
  const snapshotIdentity = buildSnapshotIdentity({
    questionId: question.id,
    retrievedAt: searchResult.retrievedAt,
    items: searchResult.items,
  });
  const { data: sourceRows, error: sourceError } = await supabase
    .from("sources")
    .upsert(
      searchResult.items.map((item) =>
        buildPersistedSourceRow(
          question.id,
          item,
          now,
          parsePublishedDate(item.publishedAt)?.iso ?? null,
        ),
      ),
      { onConflict: "question_id,url" },
    )
    .select("id,url");

  if (sourceError || !sourceRows) {
    throw new Error("搜索成功，但来源无法写入数据库。");
  }

  let previousSourceLinks: {
    source_id: string;
    content_fingerprint: string;
  }[] = [];
  if (previousSnapshot) {
    const { data: previousSources, error: previousSourcesError } = await supabase
      .from("snapshot_sources")
      .select("source_id,content_fingerprint")
      .eq("snapshot_id", previousSnapshot.id);

    if (previousSourcesError) {
      throw new Error("无法读取上一次快照的来源。");
    }

    previousSourceLinks = (previousSources ?? []).map((item) => ({
      source_id: item.source_id as string,
      content_fingerprint: item.content_fingerprint as string,
    }));
  }

  const { data: insertedSnapshot, error: snapshotError } = await supabase
    .from("snapshots")
    .insert({
      id: snapshotIdentity.id,
      question_id: question.id,
      status: "success",
      search_hash_id: searchResult.meta.searchHashId,
      result_count: searchResult.items.length,
      retrieved_at: searchResult.retrievedAt,
    })
    .select("id")
    .single();

  let snapshot = insertedSnapshot;
  let reusedSnapshot = false;
  if (snapshotError?.code === "23505") {
    const { data: existingSnapshot, error: existingSnapshotError } =
      await supabase
        .from("snapshots")
        .select("id")
        .eq("id", snapshotIdentity.id)
        .eq("question_id", question.id)
        .eq("status", "success")
        .single();

    if (existingSnapshotError || !existingSnapshot) {
      throw new Error("快照幂等校验失败，无法读取已有快照。");
    }
    snapshot = existingSnapshot;
    reusedSnapshot = true;
  } else if (snapshotError || !snapshot) {
    throw new Error("搜索成功，但快照无法写入数据库。");
  }

  const typedSources = sourceRows as SourceRow[];
  const sourceByUrl = new Map(typedSources.map((source) => [source.url, source]));
  const snapshotRows = searchResult.items.flatMap((item) => {
    const source = sourceByUrl.get(item.url);
    if (!source) {
      return [];
    }

    return [
      {
        snapshot_id: snapshot.id,
        source_id: source.id,
        content_fingerprint: sourceContentFingerprint(item),
      },
    ];
  });

  const { error: snapshotSourcesError } = await supabase
    .from("snapshot_sources")
    .upsert(snapshotRows, { onConflict: "snapshot_id,source_id" });

  if (snapshotSourcesError) {
    throw new Error("快照已创建，但来源关联写入失败。");
  }

  const newSourceCount = previousSnapshot
    ? typedSources.filter(
        (source) =>
          !previousSourceLinks.some(
            (previous) => previous.source_id === source.id,
          ),
      ).length
    : 0;
  const previousFingerprintById = new Map(
    previousSourceLinks.map((source) => [
      source.source_id,
      source.content_fingerprint,
    ]),
  );
  const changedSourceCount = previousSnapshot
    ? snapshotRows.filter((source) => {
        const previousFingerprint = previousFingerprintById.get(source.source_id);
        return (
          previousFingerprint &&
          previousFingerprint !== source.content_fingerprint
        );
      }).length
    : 0;
  const currentSourceIds = new Set(
    snapshotRows.map((source) => source.source_id),
  );
  const removedSourceCount = previousSnapshot
    ? previousSourceLinks.filter(
        (source) => !currentSourceIds.has(source.source_id),
      ).length
    : 0;

  await supabase
    .from("questions")
    .update({
      last_checked_at: searchResult.retrievedAt,
      updated_at: now,
    })
    .eq("id", question.id);

  return {
    status: reusedSnapshot
      ? "up_to_date"
      : newSourceCount > 0 ||
          changedSourceCount > 0 ||
          removedSourceCount > 0
        ? "updated"
        : "up_to_date",
    snapshotId: snapshot.id,
    newSourceCount,
    changedSourceCount,
    removedSourceCount,
    comparedToSnapshotId: previousSnapshot?.id ?? null,
  };
}
