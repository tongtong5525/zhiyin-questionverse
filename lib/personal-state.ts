import type { ExplorationVisit } from "./exploration-client";
import {
  isQuestionId,
  normalizeQuestionText,
  questionIdentityKey,
  questionStorageIdentity,
} from "./question-identity";

export type PersonalStateKind = "judgment" | "saved" | "special";

export type PersonalStorageEntry = {
  key: string;
  value: string | null;
};

export type PersonalContribution = {
  key: string;
  slug: string;
  identity: string;
  questionId?: string;
  title: string;
  text: string;
};

export type NormalizedPersonalState = {
  judgments: PersonalContribution[];
  saved: PersonalContribution[];
  special: PersonalContribution[];
};

const prefixByKind: Record<PersonalStateKind, string> = {
  judgment: "questionverse:judgment:",
  saved: "questionverse:saved:",
  special: "questionverse:special:",
};

type ParsedContribution = PersonalContribution & {
  enabled: boolean;
  priority: number;
  order: number;
};

function uniqueTitleToId(
  visits: ExplorationVisit[],
  canonicalQuestion: { title: string; questionId: string },
) {
  const candidates = new Map<string, Set<string>>();
  const addCandidate = (title: string, questionId: string) => {
    const key = questionIdentityKey(title);
    if (!key || !isQuestionId(questionId)) return;
    const ids = candidates.get(key) ?? new Set<string>();
    ids.add(questionId.trim().toLowerCase());
    candidates.set(key, ids);
  };

  visits.forEach((visit) => {
    if (!isQuestionId(visit.questionId)) return;
    addCandidate(visit.question, visit.questionId);
  });
  addCandidate(canonicalQuestion.title, canonicalQuestion.questionId);

  const unique = new Map<string, string>();
  candidates.forEach((ids, title) => {
    if (ids.size === 1) {
      unique.set(title, [...ids][0]);
    }
  });
  return unique;
}

function parseContribution({
  kind,
  entry,
  order,
  visits,
  canonicalQuestion,
}: {
  kind: PersonalStateKind;
  entry: PersonalStorageEntry;
  order: number;
  visits: ExplorationVisit[];
  canonicalQuestion: { slug: string; title: string; questionId: string };
}): ParsedContribution | null {
  const prefix = prefixByKind[kind];
  if (!entry.key.startsWith(prefix)) return null;

  const suffix = entry.key.slice(prefix.length);
  if (!suffix) return null;

  const visitTitleById = new Map(
    visits.flatMap((visit) =>
      isQuestionId(visit.questionId)
        ? [[visit.questionId.trim().toLowerCase(), visit.question]]
        : [],
    ),
  );
  const titleToId = uniqueTitleToId(visits, canonicalQuestion);
  let questionId: string | undefined;
  let title = "";
  let priority = 1;

  if (suffix.startsWith("id:") && isQuestionId(suffix.slice(3))) {
    questionId = suffix.slice(3).trim().toLowerCase();
    title =
      visitTitleById.get(questionId) ??
      (questionId === canonicalQuestion.questionId
        ? canonicalQuestion.title
        : questionId);
    priority = 3;
  } else if (suffix.startsWith("q:")) {
    title = normalizeQuestionText(suffix.slice(2));
    questionId = titleToId.get(questionIdentityKey(title)) ?? undefined;
    priority = 2;
  } else {
    if (
      suffix === canonicalQuestion.slug &&
      questionIdentityKey(suffix) === questionIdentityKey(canonicalQuestion.slug)
    ) {
      questionId = canonicalQuestion.questionId;
      title = canonicalQuestion.title;
    } else {
      title = suffix;
    }
  }

  if (!title) return null;

  const identity = questionStorageIdentity(title, questionId);
  const enabled =
    kind === "judgment"
      ? Boolean(entry.value?.trim())
      : entry.value === "1";

  return {
    key: entry.key,
    slug: suffix,
    identity,
    questionId,
    title,
    text:
      kind === "judgment"
        ? entry.value?.trim() ?? ""
        : kind === "saved"
          ? "已加入收藏"
          : "优先接收后续进展",
    enabled,
    priority,
    order,
  };
}

function pickPreferred(
  records: ParsedContribution[],
): PersonalContribution[] {
  const byIdentity = new Map<string, ParsedContribution>();
  records.forEach((record) => {
    const current = byIdentity.get(record.identity);
    if (
      !current ||
      record.priority > current.priority ||
      (record.priority === current.priority && record.order < current.order)
    ) {
      byIdentity.set(record.identity, record);
    }
  });

  return [...byIdentity.values()]
    .filter((record) => record.enabled)
    .sort((left, right) => left.order - right.order)
    .map((record) => ({
      key: record.key,
      slug: record.slug,
      identity: record.identity,
      questionId: record.questionId,
      title: record.title,
      text: record.text,
    }));
}

export function normalizePersonalState({
  entries,
  visits,
  canonicalQuestion,
}: {
  entries: PersonalStorageEntry[];
  visits: ExplorationVisit[];
  canonicalQuestion: { slug: string; title: string; questionId: string };
}): NormalizedPersonalState {
  const parsed: Record<PersonalStateKind, ParsedContribution[]> = {
    judgment: [],
    saved: [],
    special: [],
  };

  entries.forEach((entry, order) => {
    (Object.keys(prefixByKind) as PersonalStateKind[]).forEach((kind) => {
      const record = parseContribution({
        kind,
        entry,
        order,
        visits,
        canonicalQuestion,
      });
      if (record) parsed[kind].push(record);
    });
  });

  return {
    judgments: pickPreferred(parsed.judgment),
    saved: pickPreferred(parsed.saved),
    special: pickPreferred(parsed.special),
  };
}
