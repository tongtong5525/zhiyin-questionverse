import type { LiveSourceItem } from "./live-search-types";

export function buildPersistedSourceRow(
  questionId: string,
  item: LiveSourceItem,
  retrievedAt: string,
  publishedAt: string | null,
) {
  return {
    question_id: questionId,
    external_id: item.id,
    title: item.title,
    author: item.author,
    author_badge: item.authorBadge,
    url: item.url,
    summary: item.excerpt,
    source_type:
      item.contentType === "知乎回答"
        ? "answer"
        : item.contentType === "知乎文章"
          ? "article"
          : "content",
    published_at: publishedAt,
    ...(item.voteUpCount === null
      ? {}
      : { vote_up_count: item.voteUpCount }),
    ...(item.commentCount === null
      ? {}
      : { comment_count: item.commentCount }),
    retrieved_at: retrievedAt,
    /**
     * Keep the exact Zhihu item at the persistence boundary. Legacy numeric
     * columns are omitted when unknown so a previous known value is not
     * overwritten with a synthetic zero.
     */
    raw_payload: item.raw,
  };
}
