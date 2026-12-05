import {
  isQuestionId,
  normalizeQuestionText,
  questionStorageIdentity,
} from "./question-identity";

export type ExplorationVisit = {
  id: string;
  questionId?: string;
  question: string;
  eyebrow: string;
  href: string;
  visitedAt: string;
};

export const EXPLORATION_STORAGE_KEY = "questionverse:explorations:v1";

export function recordExploration(visit: Omit<ExplorationVisit, "visitedAt">) {
  const existing = loadExplorations();
  const questionId = isQuestionId(visit.questionId)
    ? visit.questionId!.trim().toLowerCase()
    : undefined;
  const identity = questionStorageIdentity(
    visit.question,
    questionId,
  );
  const normalizedQuestion =
    normalizeQuestionText(visit.question) || visit.question;
  const next: ExplorationVisit[] = [
    {
      ...visit,
      id: identity,
      questionId,
      question: normalizedQuestion,
      visitedAt: new Date().toISOString(),
    },
    ...existing.filter(
      (item) =>
        questionStorageIdentity(item.question, item.questionId) !== identity,
    ),
  ].slice(0, 12);

  try {
    window.localStorage.setItem(EXPLORATION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Exploration navigation remains usable when browser storage is blocked.
  }
}

export function loadExplorations(): ExplorationVisit[] {
  try {
    const raw = window.localStorage.getItem(EXPLORATION_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];

    const unique = new Map<string, ExplorationVisit>();
    parsed.forEach((item) => {
      if (
        !item ||
        typeof item !== "object" ||
        !("id" in item) ||
        !("question" in item) ||
        !("href" in item) ||
        !("visitedAt" in item)
      ) {
        return;
      }

      const visit = item as Partial<ExplorationVisit>;
      const {
        question: visitQuestion,
        href: visitHref,
        visitedAt: visitVisitedAt,
        eyebrow: visitEyebrow,
      } = visit;
      if (
        typeof visitQuestion !== "string" ||
        typeof visitHref !== "string" ||
        typeof visitVisitedAt !== "string"
      ) {
        return;
      }

      const questionId = isQuestionId(visit.questionId)
        ? visit.questionId.trim().toLowerCase()
        : typeof visit.id === "string" &&
            visit.id.startsWith("id:") &&
            isQuestionId(visit.id.slice(3))
          ? visit.id.slice(3).trim().toLowerCase()
          : isQuestionId(visit.id)
            ? visit.id.trim().toLowerCase()
            : undefined;
      const identity = questionStorageIdentity(visit.question, questionId);
      const current = unique.get(identity);
      if (current && current.questionId && !questionId) return;

      unique.set(identity, {
        id: identity,
        questionId,
        question: normalizeQuestionText(visitQuestion) || visitQuestion,
        eyebrow:
          typeof visitEyebrow === "string" ? visitEyebrow : "问题探索",
        href: visitHref,
        visitedAt: visitVisitedAt,
      });
    });

    const normalized = [...unique.values()].slice(0, 12);
    const serialized = JSON.stringify(normalized);
    if (raw !== serialized) {
      window.localStorage.setItem(EXPLORATION_STORAGE_KEY, serialized);
    }
    return normalized;
  } catch {
    return [];
  }
}
