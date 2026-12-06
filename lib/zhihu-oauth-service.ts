import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  buildZhihuAuthorizeUrl,
  parseZhihuOAuthTokenPayload,
  parseZhihuOAuthUserPayload,
} from "@/lib/zhihu-oauth-protocol";
import type {
  ZhihuOAuthProfile,
  ZhihuOAuthSession,
} from "@/lib/zhihu-oauth-types";

export const ZHIHU_OAUTH_ATTEMPT_COOKIE = "zhiyin_zhihu_oauth";
export const ZHIHU_OAUTH_SESSION_COOKIE = "zhiyin_zhihu_session";
export const ZHIHU_OAUTH_ATTEMPT_SECONDS = 10 * 60;

type ZhihuOAuthConfig = {
  appId: string;
  appKey: string;
  redirectUri: string;
  authorizeUrl: string;
  tokenUrl: string;
  userUrl: string;
  encryptionKey: string;
};

type StoredSessionRow = {
  token_expires_at: string;
  revoked_at: string | null;
  zhihu_oauth_users:
    | {
        zhihu_uid: string;
        hash_id: string | null;
        fullname: string;
        avatar_path: string | null;
        headline: string | null;
        profile_url: string | null;
      }
    | {
        zhihu_uid: string;
        hash_id: string | null;
        fullname: string;
        avatar_path: string | null;
        headline: string | null;
        profile_url: string | null;
      }[]
    | null;
};

let cachedEncryptionKey:
  | {
      source: string;
      key: Buffer;
    }
  | undefined;

function trimEnv(name: string) {
  return process.env[name]?.trim() ?? "";
}

export function getZhihuOAuthConfig(): ZhihuOAuthConfig | null {
  const appId = trimEnv("ZHIHU_OAUTH_APP_ID");
  const appKey = trimEnv("ZHIHU_OAUTH_APP_KEY");
  const redirectUri = trimEnv("ZHIHU_OAUTH_REDIRECT_URI");
  const encryptionKey = trimEnv("ZHIHU_OAUTH_TOKEN_ENCRYPTION_KEY");
  if (!appId || !appKey || !redirectUri || !encryptionKey) return null;

  try {
    const redirect = new URL(redirectUri);
    if (process.env.NODE_ENV === "production" && redirect.protocol !== "https:") {
      return null;
    }
    if (
      redirect.pathname !== "/auth/callback" &&
      redirect.pathname !== "/api/auth/zhihu/callback"
    ) {
      return null;
    }
  } catch {
    return null;
  }

  return {
    appId,
    appKey,
    redirectUri,
    authorizeUrl:
      trimEnv("ZHIHU_OAUTH_AUTHORIZE_URL") ||
      "https://openapi.zhihu.com/authorize",
    tokenUrl:
      trimEnv("ZHIHU_OAUTH_TOKEN_URL") ||
      "https://openapi.zhihu.com/access_token",
    userUrl:
      trimEnv("ZHIHU_OAUTH_USER_URL") || "https://openapi.zhihu.com/user",
    encryptionKey,
  };
}

export function isZhihuOAuthConfigured() {
  return Boolean(getZhihuOAuthConfig());
}

export function createOAuthRandomValue() {
  return randomBytes(32).toString("base64url");
}

export function hashOAuthValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function secureOAuthHashEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left, "utf8");
  const rightBuffer = Buffer.from(right, "utf8");
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function getEncryptionKey(source: string) {
  if (cachedEncryptionKey?.source === source) {
    return cachedEncryptionKey.key;
  }
  const key = scryptSync(
    source,
    "questionverse:zhihu-oauth-token:v1",
    32,
  );
  cachedEncryptionKey = { source, key };
  return key;
}

export function encryptZhihuOAuthToken(token: string, sourceKey: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    getEncryptionKey(sourceKey),
    iv,
  );
  const ciphertext = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptZhihuOAuthToken(
  encrypted: { ciphertext: string; iv: string; tag: string },
  sourceKey: string,
) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(sourceKey),
    Buffer.from(encrypted.iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(encrypted.tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export function createZhihuAuthorizeUrl(state: string) {
  const config = getZhihuOAuthConfig();
  if (!config) return null;
  return buildZhihuAuthorizeUrl(config, state);
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs = 15_000,
) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

export async function exchangeZhihuAuthorizationCode(code: string) {
  const config = getZhihuOAuthConfig();
  if (!config) throw new Error("ZHIHU_OAUTH_NOT_CONFIGURED");

  const body = new URLSearchParams({
    app_id: config.appId,
    app_key: config.appKey,
    grant_type: "authorization_code",
    redirect_uri: config.redirectUri,
    code,
  });
  const response = await fetchWithTimeout(config.tokenUrl, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`ZHIHU_OAUTH_TOKEN_HTTP_${response.status}`);
  }
  return parseZhihuOAuthTokenPayload(text);
}

export async function fetchZhihuOAuthProfile(accessToken: string) {
  const config = getZhihuOAuthConfig();
  if (!config) throw new Error("ZHIHU_OAUTH_NOT_CONFIGURED");

  const response = await fetchWithTimeout(config.userUrl, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`ZHIHU_OAUTH_USER_HTTP_${response.status}`);
  }
  return parseZhihuOAuthUserPayload(text);
}

export async function createZhihuOAuthSession(input: {
  profile: ZhihuOAuthProfile;
  accessToken: string;
  expiresIn: number;
}) {
  const config = getZhihuOAuthConfig();
  const supabase = getSupabaseAdmin();
  if (!config || !supabase) throw new Error("ZHIHU_OAUTH_NOT_CONFIGURED");

  const { data: user, error: userError } = await supabase
    .from("zhihu_oauth_users")
    .upsert(
      {
        zhihu_uid: input.profile.uid,
        hash_id: input.profile.hashId,
        fullname: input.profile.fullname,
        avatar_path: input.profile.avatarUrl,
        headline: input.profile.headline,
        profile_url: input.profile.profileUrl,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "zhihu_uid" },
    )
    .select("id")
    .single();
  if (userError || !user?.id) throw new Error("ZHIHU_OAUTH_USER_WRITE_FAILED");

  const sessionId = createOAuthRandomValue();
  const sessionHash = hashOAuthValue(sessionId);
  const expiresIn = Math.max(60, Math.min(input.expiresIn - 30, 30 * 86400));
  const tokenExpiresAt = new Date(
    Date.now() + input.expiresIn * 1000,
  ).toISOString();
  const encrypted = encryptZhihuOAuthToken(
    input.accessToken,
    config.encryptionKey,
  );

  const { error: sessionError } = await supabase
    .from("zhihu_oauth_sessions")
    .insert({
      session_hash: sessionHash,
      user_id: user.id,
      token_ciphertext: encrypted.ciphertext,
      token_iv: encrypted.iv,
      token_tag: encrypted.tag,
      token_expires_at: tokenExpiresAt,
    });
  if (sessionError) throw new Error("ZHIHU_OAUTH_SESSION_WRITE_FAILED");

  return {
    sessionId,
    expiresIn,
    expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
  };
}

export async function getZhihuOAuthSession(
  sessionId: string | null | undefined,
): Promise<ZhihuOAuthSession> {
  const configured = isZhihuOAuthConfigured();
  if (!sessionId) {
    return { ok: true, configured, authenticated: false };
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return {
      ok: false,
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "登录会话暂时不可用。",
      },
    };
  }

  const { data, error } = await supabase
    .from("zhihu_oauth_sessions")
    .select(
      "token_expires_at,revoked_at,zhihu_oauth_users!inner(zhihu_uid,hash_id,fullname,avatar_path,headline,profile_url)",
    )
    .eq("session_hash", hashOAuthValue(sessionId))
    .maybeSingle();
  if (error) {
    return {
      ok: false,
      error: {
        code: "DATABASE_ERROR",
        message: "暂时无法读取登录会话。",
      },
    };
  }
  if (!data) {
    return { ok: true, configured, authenticated: false };
  }

  const row = data as unknown as StoredSessionRow;
  if (row.revoked_at) {
    return {
      ok: true,
      configured,
      authenticated: false,
      reason: "REVOKED",
    };
  }
  if (new Date(row.token_expires_at).getTime() <= Date.now()) {
    return {
      ok: true,
      configured,
      authenticated: false,
      reason: "EXPIRED",
    };
  }

  const profile = Array.isArray(row.zhihu_oauth_users)
    ? row.zhihu_oauth_users[0]
    : row.zhihu_oauth_users;
  if (!profile) {
    return { ok: true, configured, authenticated: false };
  }

  return {
    ok: true,
    configured,
    authenticated: true,
    expiresAt: row.token_expires_at,
    profile: {
      uid: profile.zhihu_uid,
      hashId: profile.hash_id ?? "",
      fullname: profile.fullname,
      avatarUrl: profile.avatar_path,
      headline: profile.headline ?? "",
      profileUrl: profile.profile_url,
    },
  };
}

export async function revokeZhihuOAuthSession(sessionId: string | null) {
  if (!sessionId) return;
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("ZHIHU_OAUTH_SESSION_STORE_UNAVAILABLE");

  const { error } = await supabase
    .from("zhihu_oauth_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("session_hash", hashOAuthValue(sessionId))
    .is("revoked_at", null);
  if (error) throw new Error("ZHIHU_OAUTH_SESSION_REVOKE_FAILED");
}
