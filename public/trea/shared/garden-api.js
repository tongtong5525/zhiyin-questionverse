/**
 * Browser bridge shared by the Trea journey stage and the magic garden runtime.
 * The visitor identity is the same anonymous UUID used by the rest of 知因.
 */
import './journey-identity.js';

export const VISITOR_STORAGE_KEY = "questionverse:visitor:v1";
export const VISITOR_HEADER = "x-questionverse-visitor";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return typeof value === "string" && uuidPattern.test(value.trim());
}

export function getVisitorId() {
  const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
  if (isUuid(existing)) return existing.trim();

  const visitorId = crypto.randomUUID();
  window.localStorage.setItem(VISITOR_STORAGE_KEY, visitorId);
  return visitorId;
}

function runStorageKey(question, questionId) {
  return window.ZYIdentity.scopedKey(
    "questionverse:journey-run:v1",
    question,
    questionId,
  );
}

export function getJourneyRunId(question, questionId) {
  const key = runStorageKey(question, questionId);
  const existing = window.sessionStorage.getItem(key);
  if (isUuid(existing)) return existing.trim();

  const runId = crypto.randomUUID();
  window.sessionStorage.setItem(key, runId);
  return runId;
}

async function gardenRequest(path, options = {}) {
  const response = await fetch(path, {
    cache: "no-store",
    ...options,
    headers: {
      [VISITOR_HEADER]: getVisitorId(),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers ?? {}),
    },
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) {
    throw new Error(
      payload?.error?.message || "庭院服务暂时不可用，请稍后重试。",
    );
  }
  return payload;
}

export function loadGardenState() {
  return gardenRequest("/api/garden");
}

export function completeJourneyExploration({
  question,
  questionId,
  runId,
}) {
  return gardenRequest("/api/garden/completions", {
    method: "POST",
    body: JSON.stringify({
      q: question,
      questionId: questionId || undefined,
      runId,
    }),
  });
}

export function claimGardenGrowth(completionId) {
  return gardenRequest("/api/garden/growth", {
    method: "POST",
    body: JSON.stringify({ completionId }),
  });
}

export function gardenCompletionUrl({
  completionId,
  question,
  questionId,
}) {
  const params = new URLSearchParams({ mode: "complete" });
  if (completionId) params.set("completionId", completionId);
  const normalizedQuestion = window.ZYIdentity.normalizeQuestion(question);
  if (normalizedQuestion) params.set("q", normalizedQuestion);
  if (window.ZYIdentity.isQuestionId(questionId)) {
    params.set("questionId", questionId.trim().toLowerCase());
  }
  return `/garden?${params.toString()}`;
}

export function navigateTop(url) {
  if (window.top && window.top !== window) {
    window.top.location.assign(url);
    return;
  }
  window.location.assign(url);
}
