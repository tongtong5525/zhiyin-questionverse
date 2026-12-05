import {
  isQuestionId,
  normalizeQuestionText,
} from "./question-identity";

export function appendJourneyQuestion(
  href: string,
  question?: string,
  questionId?: string,
) {
  const normalized = normalizeQuestionText(question) || undefined;
  const normalizedId = isQuestionId(questionId)
    ? questionId?.trim().toLowerCase()
    : undefined;
  if (!normalized && !normalizedId) {
    return href;
  }

  const url = new URL(href, "https://questionverse.local");
  if (normalized) {
    url.searchParams.set("q", normalized);
  }
  if (normalizedId) {
    url.searchParams.set("questionId", normalizedId);
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
