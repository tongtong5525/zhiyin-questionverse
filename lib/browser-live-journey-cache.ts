import type { LiveSearchSuccess } from "./live-search-types";
import { questionStorageIdentity } from "./question-identity";

export const LIVE_JOURNEY_CACHE_PREFIX = "questionverse:live-journey:v1:";
export const LIVE_JOURNEY_CACHE_TTL = 20 * 60 * 1000;

export type CachedLiveJourney = {
  savedAt: number;
  question: string;
  questionId?: string;
  retrievedAt: string;
  items: LiveSearchSuccess;
};

function cacheKey(question: string, questionId?: string) {
  return `${LIVE_JOURNEY_CACHE_PREFIX}${questionStorageIdentity(
    question,
    questionId,
  )}`;
}

function parseCacheEntry(
  raw: string | null,
  question: string,
  questionId?: string,
): CachedLiveJourney | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as CachedLiveJourney;
    if (
      parsed.question === question &&
      questionStorageIdentity(parsed.question, parsed.questionId) ===
        questionStorageIdentity(question, questionId) &&
      Date.now() - parsed.savedAt < LIVE_JOURNEY_CACHE_TTL &&
      parsed.items?.ok
    ) {
      return parsed;
    }
  } catch {
    return null;
  }

  return null;
}

export function readLiveJourneyCache(
  question: string,
  questionId?: string,
) {
  if (typeof window === "undefined") return null;

  const key = cacheKey(question, questionId);
  try {
    const shared = parseCacheEntry(
      window.localStorage.getItem(key),
      question,
      questionId,
    );
    if (shared) return shared;
  } catch {
    // Fall back to tab-local storage when shared storage is unavailable.
  }

  try {
    return parseCacheEntry(
      window.sessionStorage.getItem(key),
      question,
      questionId,
    );
  } catch {
    return null;
  }
}

export function writeLiveJourneyCache(
  question: string,
  questionId: string | undefined,
  payload: LiveSearchSuccess,
) {
  if (typeof window === "undefined") return;

  const key = cacheKey(question, questionId);
  const serialized = JSON.stringify({
    savedAt: Date.now(),
    question,
    questionId,
    retrievedAt: payload.retrievedAt,
    items: payload,
  } satisfies CachedLiveJourney);

  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      storage.setItem(key, serialized);
      return;
    } catch {
      // Try the next storage backend.
    }
  }
}

export function clearLiveJourneyCache(
  question: string,
  questionId?: string,
) {
  if (typeof window === "undefined") return;

  const key = cacheKey(question, questionId);
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      storage.removeItem(key);
    } catch {
      // A blocked storage API should not block a fresh request.
    }
  }
}
