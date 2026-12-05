import "server-only";

import type { FollowUpdate } from "./follow-types";
import { getSnapshotReport } from "./report-data";
import { getSupabaseAdmin } from "./supabase-admin";

type FollowActivity = {
  updatedAt: string | null;
  update: FollowUpdate | null;
  checkErrorCode: string | null;
};

function emptyActivity(): FollowActivity {
  return {
    updatedAt: null,
    update: null,
    checkErrorCode: null,
  };
}

function trimText(value: string, limit = 220) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= limit) return normalized;
  return `${normalized.slice(0, limit).trimEnd()}…`;
}

export async function getFollowActivity({
  snapshotId,
  status,
}: {
  snapshotId: string | null;
  status: "up_to_date" | "updated" | "check_failed";
}): Promise<FollowActivity> {
  if (!snapshotId) return emptyActivity();

  if (status === "check_failed") {
    const supabase = getSupabaseAdmin();
    if (!supabase) return emptyActivity();

    const { data } = await supabase
      .from("snapshots")
      .select("error_code")
      .eq("id", snapshotId)
      .maybeSingle();

    return {
      ...emptyActivity(),
      checkErrorCode:
        typeof data?.error_code === "string" ? data.error_code : null,
    };
  }

  const report = await getSnapshotReport(snapshotId);
  if (!report) return emptyActivity();

  if (report.snapshot.status === "failed") {
    return {
      ...emptyActivity(),
      checkErrorCode: report.snapshot.errorCode ?? null,
    };
  }

  const addedSources = report.addedSources;
  const changedSourceCount = report.changedSourceCount;
  const removedSourceCount = report.removedSourceCount;
  const changeCount =
    addedSources.length + changedSourceCount + removedSourceCount;

  if (changeCount === 0) {
    return {
      updatedAt: report.snapshot.retrievedAt,
      update: null,
      checkErrorCode: null,
    };
  }

  const parts: string[] = [];
  if (addedSources.length > 0) {
    parts.push(
      `新增 ${addedSources.length} 条来源${addedSources[0] ? `，例如《${addedSources[0].title}》` : ""}。`,
    );
  }
  if (changedSourceCount > 0) {
    parts.push(`已有来源中有 ${changedSourceCount} 条内容发生变化。`);
  }
  if (removedSourceCount > 0) {
    parts.push(
      `本次检索中有 ${removedSourceCount} 条此前来源未再次出现。`,
    );
  }

  const firstAdded = addedSources[0];
  const firstSourceText =
    firstAdded && firstAdded.summary
      ? trimText(firstAdded.summary)
      : "打开快照报告可核对每条新增来源的标题、作者、发布时间与原文。";

  return {
    updatedAt: report.snapshot.retrievedAt,
    update: {
      title:
        addedSources.length > 0
          ? `新增 ${addedSources.length} 条来源`
          : changedSourceCount > 0
            ? "来源内容发生变化"
            : "来源集合发生变化",
      text: `${parts.join("")}${firstAdded ? ` ${firstSourceText}` : ""}`.trim(),
      snapshotId: report.snapshot.id,
      sourceTitle: firstAdded?.title,
      sourceUrl: firstAdded?.url,
    },
    checkErrorCode: null,
  };
}
