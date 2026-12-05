import type {
  LiveSourceItem,
  RawZhihuSearchItem,
} from "./live-search-types";

type RawSearchItem = {
  AuthorAvatar?: unknown;
  AuthorBadge?: unknown;
  AuthorBadgeText?: unknown;
  AuthorName?: unknown;
  AuthorSignature?: unknown;
  AuthorityLevel?: unknown;
  CommentCount?: unknown;
  CommentInfoList?: unknown;
  ContentID?: unknown;
  ContentText?: unknown;
  ContentType?: unknown;
  CreateTime?: unknown;
  EditTime?: unknown;
  Headline?: unknown;
  RankingScore?: unknown;
  Title?: unknown;
  Url?: unknown;
  VoteUpCount?: unknown;
};

function normalizeText(value = "") {
  return value
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function textOrNull(value: unknown) {
  if (typeof value !== "string") return null;
  return value.trim() ? value : null;
}

function numberOrNull(value: unknown) {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function integerOrNull(value: unknown) {
  const parsed = numberOrNull(value);
  return parsed !== null && Number.isSafeInteger(parsed) ? parsed : null;
}

function stripMarkup(value: string) {
  return value.replace(/<[^>]*>/g, "");
}

function createExcerpt(value = "") {
  const normalized = normalizeText(stripMarkup(value)).replace(/\n+/g, " ");
  if (normalized.length <= 340) {
    return normalized;
  }
  return `${normalized.slice(0, 340).trimEnd()}…`;
}

function cleanTitle(value = "") {
  return normalizeText(value).replace(/\s*-\s*知乎\s*$/u, "");
}

function cleanUrl(value = "") {
  try {
    const url = new URL(value);
    url.searchParams.delete("utm_medium");
    url.searchParams.delete("utm_source");
    return url.toString();
  } catch {
    return value;
  }
}

function formatPublishedAt(timestamp?: number) {
  if (timestamp === undefined || !Number.isFinite(timestamp)) {
    return "时间未知";
  }
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(timestamp * 1000));
}

function normalizeCommentInfoList(value: unknown) {
  if (!Array.isArray(value)) return null;
  return value.map((item) => ({
    Content:
      item && typeof item === "object"
        ? textOrNull((item as { Content?: unknown }).Content)
        : null,
  }));
}

export function normalizeSearchItem(
  item: RawSearchItem,
  index = 0,
): LiveSourceItem {
  const raw: RawZhihuSearchItem = {
    Title: textOrNull(item.Title),
    Headline: textOrNull(item.Headline),
    ContentType: textOrNull(item.ContentType),
    ContentID: textOrNull(item.ContentID),
    ContentText: textOrNull(item.ContentText),
    Url: textOrNull(item.Url),
    VoteUpCount: integerOrNull(item.VoteUpCount),
    CommentCount: integerOrNull(item.CommentCount),
    AuthorName: textOrNull(item.AuthorName),
    AuthorSignature: textOrNull(item.AuthorSignature),
    AuthorAvatar: textOrNull(item.AuthorAvatar),
    AuthorBadge: textOrNull(item.AuthorBadge),
    AuthorBadgeText: textOrNull(item.AuthorBadgeText),
    EditTime: integerOrNull(item.EditTime),
    CreateTime: integerOrNull(item.CreateTime),
    AuthorityLevel: textOrNull(item.AuthorityLevel),
    RankingScore: numberOrNull(item.RankingScore),
    CommentInfoList: normalizeCommentInfoList(item.CommentInfoList),
  };
  const sourceTime = raw.CreateTime ?? raw.EditTime;
  const excerptSource =
    raw.ContentText !== null
      ? { basis: "ContentText" as const, value: raw.ContentText }
      : raw.Headline !== null
        ? { basis: "Headline" as const, value: raw.Headline }
        : { basis: null, value: "" };
  const cleanedUrl = cleanUrl(raw.Url ?? "");

  return {
    id: raw.ContentID || cleanedUrl || `source-${index + 1}`,
    title: raw.Title ? cleanTitle(raw.Title) : "标题未知",
    author: raw.AuthorName ? normalizeText(raw.AuthorName) : "作者未知",
    authorBadge: raw.AuthorBadgeText
      ? normalizeText(raw.AuthorBadgeText)
      : "",
    authorSignature: raw.AuthorSignature
      ? normalizeText(raw.AuthorSignature)
      : null,
    contentType:
      raw.ContentType === "Answer"
        ? "知乎回答"
        : raw.ContentType === "Article"
          ? "知乎文章"
          : raw.ContentType === "Question"
            ? "知乎问题"
            : "内容类型未知",
    excerpt: excerptSource.value
      ? createExcerpt(excerptSource.value)
      : "摘要未知",
    excerptBasis: excerptSource.basis,
    url: cleanedUrl,
    publishedAt: formatPublishedAt(sourceTime ?? undefined),
    timeBasis:
      raw.CreateTime !== null
        ? "CreateTime"
        : raw.EditTime !== null
          ? "EditTime"
          : null,
    createTime: raw.CreateTime,
    editTime: raw.EditTime,
    authorityLevel: raw.AuthorityLevel,
    rankingScore: raw.RankingScore,
    voteUpCount: raw.VoteUpCount,
    commentCount: raw.CommentCount,
    raw,
  };
}
