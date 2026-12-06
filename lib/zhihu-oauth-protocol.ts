import type { ZhihuOAuthProfile } from "./zhihu-oauth-types";

type ZhihuOAuthUrlConfig = {
  appId: string;
  redirectUri: string;
  authorizeUrl: string;
};

type ZhihuOAuthToken = {
  accessToken: string;
  expiresIn: number;
};

function readRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function readString(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === "string" ? value.trim() : "";
}

export function sanitizeZhihuOAuthReturnTo(
  value: string | null | undefined,
  fallback = "/me",
) {
  const candidate = value?.trim() ?? "";
  if (
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\")
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(candidate, "https://questionverse.invalid");
    if (parsed.origin !== "https://questionverse.invalid") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function buildZhihuAuthorizeUrl(
  config: ZhihuOAuthUrlConfig,
  state: string,
) {
  const url = new URL(config.authorizeUrl);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("app_id", config.appId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  return url;
}

export function parseZhihuOAuthTokenPayload(payloadText: string) {
  const payload = readRecord(JSON.parse(payloadText));
  if (!payload) {
    throw new Error("OAuth token response is not an object");
  }

  const data = readRecord(payload.data);
  const accessToken =
    readString(payload, "access_token") || readString(data ?? {}, "access_token");
  const rawExpiresIn = payload.expires_in ?? data?.expires_in;
  const expiresIn = Number(rawExpiresIn);

  if (!accessToken) {
    throw new Error("OAuth token response has no access_token");
  }

  return {
    accessToken,
    expiresIn:
      Number.isFinite(expiresIn) && expiresIn > 0
        ? Math.floor(expiresIn)
        : 3600,
  } satisfies ZhihuOAuthToken;
}

/**
 * Zhihu may return uid as an int64 JSON number. Quoting only that field before
 * JSON.parse prevents JavaScript from silently losing precision.
 */
export function parseZhihuOAuthUserPayload(
  payloadText: string,
): ZhihuOAuthProfile {
  const normalized = payloadText.replace(
    /("uid"\s*:\s*)(-?\d{16,})(?=\s*[,}])/g,
    '$1"$2"',
  );
  const payload = readRecord(JSON.parse(normalized));
  if (!payload) {
    throw new Error("Zhihu user response is not an object");
  }

  const data = readRecord(payload.data) ?? payload;
  const uidValue = data.uid;
  const uid =
    typeof uidValue === "string" || typeof uidValue === "number"
      ? String(uidValue).trim()
      : "";
  const fullname = readString(data, "fullname");

  if (!/^\d+$/.test(uid) || !fullname) {
    throw new Error("Zhihu user response has no valid identity");
  }

  const avatarUrl = readString(data, "avatar_path");
  const profileUrl = readString(data, "url");

  return {
    uid,
    hashId: readString(data, "hash_id"),
    fullname: fullname.slice(0, 80),
    avatarUrl: /^https:\/\/(?:[a-z0-9-]+\.)*zhimg\.com\//i.test(avatarUrl)
      ? avatarUrl
      : null,
    headline: readString(data, "headline").slice(0, 240),
    profileUrl: /^https:\/\/openapi\.zhihu\.com\//i.test(profileUrl)
      ? profileUrl
      : null,
  };
}
