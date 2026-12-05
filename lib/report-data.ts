import "server-only";

import { getSupabaseAdmin } from "./supabase-admin";

type SnapshotRow = {
  id: string;
  question_id: string;
  status: "success" | "failed";
  result_count: number;
  error_code: string | null;
  error_message: string | null;
  retrieved_at: string;
  questions:
    | {
        id: string;
        slug: string;
        title: string;
        summary: string;
      }
    | {
        id: string;
        slug: string;
        title: string;
        summary: string;
      }[]
    | null;
};

type ReportSource = {
  id: string;
  title: string;
  author: string;
  url: string;
  summary: string;
  published_at: string | null;
  vote_up_count: number;
  content_fingerprint: string;
};

export async function getSnapshotReport(snapshotId: string) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error("Supabase 服务端配置不可用。");
  }

  const { data: snapshot, error: snapshotError } = await supabase
    .from("snapshots")
    .select(
      "id,question_id,status,result_count,error_code,error_message,retrieved_at,questions!inner(id,slug,title,summary)",
    )
    .eq("id", snapshotId)
    .maybeSingle<SnapshotRow>();

  if (snapshotError || !snapshot) {
    return null;
  }

  const question = Array.isArray(snapshot.questions)
    ? snapshot.questions[0]
    : snapshot.questions;

  if (!question) {
    return null;
  }

  const { data: currentSourceLinks, error: currentSourcesError } =
    await supabase
      .from("snapshot_sources")
      .select(
        "content_fingerprint,sources!inner(id,title,author,url,summary,published_at,vote_up_count)",
      )
      .eq("snapshot_id", snapshot.id);

  if (currentSourcesError) {
    throw new Error("无法读取快照来源。");
  }

  const { data: previousSnapshot, error: previousError } = await supabase
    .from("snapshots")
    .select("id,retrieved_at")
    .eq("question_id", snapshot.question_id)
    .eq("status", "success")
    .neq("id", snapshot.id)
    .order("retrieved_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (previousError) {
    throw new Error("无法读取上一份快照。");
  }

  let previousLinks: {
    source_id: string;
    content_fingerprint: string;
  }[] = [];

  if (previousSnapshot) {
    const { data, error } = await supabase
      .from("snapshot_sources")
      .select("source_id,content_fingerprint")
      .eq("snapshot_id", previousSnapshot.id);

    if (error) {
      throw new Error("无法读取上一份快照的来源。");
    }

    previousLinks = data ?? [];
  }

  const currentSources: ReportSource[] = (currentSourceLinks ?? []).flatMap(
    (link) => {
      const rawSource = link.sources as
        | Omit<ReportSource, "content_fingerprint">
        | Omit<ReportSource, "content_fingerprint">[]
        | null;
      const source = Array.isArray(rawSource) ? rawSource[0] : rawSource;

      if (!source) {
        return [];
      }

      return [
        {
          ...source,
          content_fingerprint: link.content_fingerprint as string,
        },
      ];
    },
  );

  const previousById = new Map(
    previousLinks.map((source) => [source.source_id, source.content_fingerprint]),
  );
  const currentIds = new Set(currentSources.map((source) => source.id));
  const addedSources = previousSnapshot
    ? currentSources.filter((source) => !previousById.has(source.id))
    : [];
  const changedSources = previousSnapshot
    ? currentSources.filter((source) => {
        const previousFingerprint = previousById.get(source.id);
        return (
          previousFingerprint &&
          previousFingerprint !== source.content_fingerprint
        );
      })
    : [];
  const removedSourceCount = previousSnapshot
    ? previousLinks.filter((source) => !currentIds.has(source.source_id)).length
    : 0;

  return {
    snapshot: {
      id: snapshot.id,
      status: snapshot.status,
      resultCount: snapshot.result_count,
      errorCode: snapshot.error_code,
      errorMessage: snapshot.error_message,
      retrievedAt: snapshot.retrieved_at,
    },
    question,
    previousRetrievedAt: previousSnapshot?.retrieved_at ?? null,
    sources: currentSources,
    addedSources,
    changedSourceCount: changedSources.length,
    removedSourceCount,
  };
}
