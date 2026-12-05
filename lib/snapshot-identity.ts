import { createHash } from "node:crypto";
import type { LiveSourceItem } from "./live-search-types";
import { parsePublishedDate } from "./published-date";

export type SnapshotIdentity = {
  fingerprint: string;
  id: string;
};

function stableSourceRecord(item: LiveSourceItem) {
  return {
    url: item.url.trim(),
    publishedAt: parsePublishedDate(item.publishedAt)?.iso ?? "",
    title: item.title,
    excerpt: item.excerpt,
    voteUpCount: item.voteUpCount,
    commentCount: item.commentCount,
  };
}

export function sourceContentFingerprint(item: LiveSourceItem) {
  return createHash("sha256")
    .update(
      `${item.title}\n${item.excerpt}\n${item.voteUpCount}\n${item.commentCount}`,
    )
    .digest("hex");
}

function deterministicUuid(fingerprint: string) {
  const hex = fingerprint.replace(/^sha256:/, "").slice(0, 32).split("");
  hex[12] = "5";
  hex[16] = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join("");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(
    12,
    16,
  )}-${value.slice(16, 20)}-${value.slice(20)}`;
}

export function buildSnapshotIdentity({
  questionId,
  retrievedAt,
  items,
}: {
  questionId: string;
  retrievedAt: string;
  items: LiveSourceItem[];
}): SnapshotIdentity {
  const normalizedRetrievedAt = parsePublishedDate(retrievedAt)?.iso;
  if (!normalizedRetrievedAt) {
    throw new Error("快照检索时间格式无效。");
  }

  const sources = items
    .map(stableSourceRecord)
    .sort((left, right) =>
      `${left.url}\u0000${left.publishedAt}`.localeCompare(
        `${right.url}\u0000${right.publishedAt}`,
      ),
    );
  const fingerprint = `sha256:${createHash("sha256")
    .update(
      JSON.stringify({
        questionId: questionId.toLowerCase(),
        retrievedAt: normalizedRetrievedAt,
        sources,
      }),
    )
    .digest("hex")}`;

  return {
    fingerprint,
    id: deterministicUuid(fingerprint),
  };
}
