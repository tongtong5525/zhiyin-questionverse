import {
  FOLLOW_CHANGE_EVENT,
  VISITOR_HEADER,
  VISITOR_STORAGE_KEY,
  type FollowApiResponse,
} from "./follow-types";

export function getVisitorId() {
  const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
  if (
    existing &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      existing,
    )
  ) {
    return existing;
  }

  const visitorId = crypto.randomUUID();
  window.localStorage.setItem(VISITOR_STORAGE_KEY, visitorId);
  return visitorId;
}

async function followRequest(
  method: "GET" | "POST",
  body?: Record<string, string>,
) {
  const response = await fetch("/api/follows", {
    method,
    headers: {
      [VISITOR_HEADER]: getVisitorId(),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });

  const payload = (await response.json()) as FollowApiResponse;
  if (!payload.ok) {
    throw new Error(payload.error.message);
  }

  return payload;
}

export async function loadFollows() {
  const payload = await followRequest("GET");
  return payload.follows;
}

export async function setFollow(slug: string, shouldFollow: boolean) {
  const payload = await followRequest("POST", {
    action: shouldFollow ? "follow" : "unfollow",
    slug,
  });
  return payload.follows;
}

export async function setFollowWithIdentity(
  slug: string,
  questionId: string,
  shouldFollow: boolean,
) {
  const payload = await followRequest("POST", {
    action: shouldFollow ? "follow" : "unfollow",
    slug,
    questionId,
  });
  return payload.follows;
}

export function checkFollow(slug: string, questionId?: string) {
  return followRequest("POST", {
    action: "check",
    slug,
    ...(questionId ? { questionId } : {}),
  });
}

export function announceFollowChange() {
  window.dispatchEvent(new Event(FOLLOW_CHANGE_EVENT));
}
