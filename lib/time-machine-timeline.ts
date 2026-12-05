import type { LiveSourceItem } from "./live-search-types";
import { parsePublishedDate } from "./published-date";

export type ChronoTone = "gold" | "blue" | "violet" | "jade";

export type ChronoNode = {
  id: string;
  index: number;
  year: string;
  monthDay: string;
  dateLabel: string;
  displayCode: string;
  title: string;
  author: string;
  excerpt: string;
  fullExcerpt: string;
  url: string;
  tone: ChronoTone;
  questionTitle?: string;
  authorBadge?: string;
  contentType?: string;
  voteUpCount?: number;
  commentCount?: number;
};

export type ChronoTimeline = {
  nodes: ChronoNode[];
  archiveNodes?: ChronoNode[];
  rangeStart: string;
  rangeEnd: string;
  source: "live" | "curated" | "demo";
  retrievedAt?: string;
};

type DatedItem = {
  item: LiveSourceItem;
  sortKey: string;
  year: string;
  month: string;
  day: string;
};

const toneOrder: ChronoTone[] = ["gold", "blue", "violet", "jade"];

function completeSourceExcerpt(item: LiveSourceItem) {
  const rawText = item.raw?.ContentText;
  if (!rawText?.trim()) return item.excerpt;

  return rawText
    .replace(/\r/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseDateParts(value: string) {
  const parsed = parsePublishedDate(value);
  if (!parsed) return null;

  return {
    year: parsed.year,
    month: parsed.month,
    day: parsed.day,
    sortKey: parsed.sortKey,
  };
}

function parsePublishedAt(item: LiveSourceItem): DatedItem | null {
  const date = parseDateParts(item.publishedAt);
  return date ? { item, ...date } : null;
}

function representativeIndexes(length: number, limit: number) {
  if (length <= limit) {
    return Array.from({ length }, (_, index) => index);
  }

  return Array.from({ length: limit }, (_, index) =>
    Math.round((index * (length - 1)) / (limit - 1)),
  );
}

export function buildChronoTimeline(
  items: LiveSourceItem[],
  retrievedAt: string,
): ChronoTimeline | null {
  const dated = items
    .map(parsePublishedAt)
    .filter((item): item is DatedItem => Boolean(item))
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  if (dated.length === 0) return null;

  const byDate = new Map<string, DatedItem>();
  for (const entry of dated) {
    const existing = byDate.get(entry.sortKey);
    if (
      !existing ||
      (entry.item.voteUpCount ?? Number.NEGATIVE_INFINITY) >
        (existing.item.voteUpCount ?? Number.NEGATIVE_INFINITY)
    ) {
      byDate.set(entry.sortKey, entry);
    }
  }

  const uniqueDates = [...byDate.values()];
  const selected = representativeIndexes(uniqueDates.length, 6).map(
    (index) => uniqueDates[index],
  );
  const nodes = selected.map((entry, index): ChronoNode => ({
    id: entry.item.id,
    index,
    year: entry.year,
    monthDay: `${entry.month}.${entry.day}`,
    dateLabel: `${entry.year}.${entry.month}.${entry.day}`,
    displayCode: `COORD ${String(index + 1).padStart(2, "0")}`,
    title: entry.item.title,
    author: entry.item.author,
    excerpt: entry.item.excerpt,
    fullExcerpt: completeSourceExcerpt(entry.item),
    url: entry.item.url,
    tone: toneOrder[index % toneOrder.length],
    questionTitle: entry.item.title,
    authorBadge: entry.item.authorBadge,
    contentType: entry.item.contentType,
    voteUpCount: entry.item.voteUpCount ?? undefined,
    commentCount: entry.item.commentCount ?? undefined,
  }));
  const archiveNodes = dated.map((entry, index): ChronoNode => ({
    id: entry.item.id,
    index,
    year: entry.year,
    monthDay: `${entry.month}.${entry.day}`,
    dateLabel: `${entry.year}.${entry.month}.${entry.day}`,
    displayCode: `ARCHIVE ${String(index + 1).padStart(2, "0")}`,
    title: entry.item.title,
    author: entry.item.author,
    excerpt: entry.item.excerpt,
    fullExcerpt: completeSourceExcerpt(entry.item),
    url: entry.item.url,
    tone: toneOrder[index % toneOrder.length],
    questionTitle: entry.item.title,
    authorBadge: entry.item.authorBadge,
    contentType: entry.item.contentType,
    voteUpCount: entry.item.voteUpCount ?? undefined,
    commentCount: entry.item.commentCount ?? undefined,
  }));
  const first = uniqueDates[0];
  const last = uniqueDates[uniqueDates.length - 1];

  return {
    nodes,
    archiveNodes,
    rangeStart: `${first.year}.${first.month}.${first.day}`,
    rangeEnd: `${last.year}.${last.month}.${last.day}`,
    source: "live",
    retrievedAt,
  };
}

export function buildDemoChronoTimeline(
  nodes: Array<{
    id: string;
    label: string;
    period: string;
    context: string;
  }>,
): ChronoTimeline {
  return {
    nodes: nodes.map((node, index) => ({
      id: node.id,
      index,
      year: "演示",
      monthDay: node.period,
      dateLabel: node.period,
      displayCode: `DEMO ${String(index + 1).padStart(2, "0")}`,
      title: node.label,
      author: "示例数据",
      excerpt: node.context,
      fullExcerpt: node.context,
      url: "",
      tone: toneOrder[index % toneOrder.length],
    })),
    rangeStart: "演示起点",
    rangeEnd: "演示阶段",
    source: "demo",
  };
}

export function buildCuratedChronoTimeline(
  sources: Array<{
    id: string;
    title: string;
    author: string;
    excerpt: string;
    url: string;
    publishedAt: string;
  }>,
): ChronoTimeline | null {
  const dated = sources
    .flatMap((source) => {
      const date = parseDateParts(source.publishedAt);
      return date ? [{ source, ...date }] : [];
    })
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  if (dated.length === 0) return null;

  const nodes = dated.map((entry, index): ChronoNode => ({
    id: entry.source.id,
    index,
    year: entry.year,
    monthDay: `${entry.month}.${entry.day}`,
    dateLabel: `${entry.year}.${entry.month}.${entry.day}`,
    displayCode: `SOURCE ${String(index + 1).padStart(2, "0")}`,
    title: entry.source.title,
    author: entry.source.author,
    excerpt: entry.source.excerpt,
    fullExcerpt: entry.source.excerpt,
    url: entry.source.url,
    tone: toneOrder[index % toneOrder.length],
  }));

  return {
    nodes,
    rangeStart: nodes[0].dateLabel,
    rangeEnd: nodes[nodes.length - 1].dateLabel,
    source: "curated",
  };
}
