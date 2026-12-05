import { questionStorageKey } from "./question-identity";

export const VIEWPOINT_FAVORITES_EVENT =
  "questionverse:viewpoint-favorites-change";

const viewpointIdPrefix = "viewpoint:";
const favoritesPrefix = "zhiyin.favorites";

function storageKey(question: string, questionId?: string) {
  return questionStorageKey(favoritesPrefix, question, questionId);
}

function storedEntry(viewpointId: string) {
  return `${viewpointIdPrefix}${viewpointId}`;
}

function readFavorites(question: string, questionId?: string) {
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(storageKey(question, questionId)) ?? "[]",
    );
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

export function isViewpointFavorite(
  question: string,
  questionId: string | undefined,
  viewpointId: string,
) {
  return readFavorites(question, questionId).includes(
    storedEntry(viewpointId),
  );
}

export function toggleViewpointFavorite(
  question: string,
  questionId: string | undefined,
  viewpointId: string,
) {
  const key = storageKey(question, questionId);
  const entry = storedEntry(viewpointId);
  const favorites = readFavorites(question, questionId);
  const index = favorites.indexOf(entry);
  if (index >= 0) favorites.splice(index, 1);
  else favorites.push(entry);

  window.localStorage.setItem(key, JSON.stringify(favorites));
  window.dispatchEvent(
    new CustomEvent(VIEWPOINT_FAVORITES_EVENT, {
      detail: { key, viewpointId, saved: index < 0 },
    }),
  );
  return index < 0;
}

export function viewpointFavoritesStorageKey(
  question: string,
  questionId?: string,
) {
  return storageKey(question, questionId);
}
