import type { NextRequest } from "next/server";
import { connection, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  ZHIHU_OAUTH_ATTEMPT_COOKIE,
  ZHIHU_OAUTH_SESSION_COOKIE,
  createZhihuOAuthSession,
  exchangeZhihuAuthorizationCode,
  fetchZhihuOAuthProfile,
  getZhihuOAuthConfig,
  hashOAuthValue,
  secureOAuthHashEqual,
} from "@/lib/zhihu-oauth-service";

type OAuthAttempt = {
  id: string;
  state_hash: string;
  return_to: string;
};

function clearAttemptCookie(response: NextResponse, secure: boolean) {
  response.cookies.set({
    name: ZHIHU_OAUTH_ATTEMPT_COOKIE,
    value: "",
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

function loginError(request: NextRequest, code: string) {
  const url = new URL("/login", request.url);
  url.searchParams.set("error", code);
  const response = NextResponse.redirect(url, 303);
  clearAttemptCookie(response, request.nextUrl.protocol === "https:");
  response.headers.set("Cache-Control", "no-store");
  return response;
}
export async function GET(request: NextRequest) {
  await connection();
  const config = getZhihuOAuthConfig();
  if (!config) return loginError(request, "not_configured");

  const upstreamError = request.nextUrl.searchParams.get("error");
  if (upstreamError) {
    return loginError(
      request,
      upstreamError === "access_denied" ? "access_denied" : "authorization_failed",
    );
  }

  const code =
    request.nextUrl.searchParams.get("authorization_code")?.trim() ||
    request.nextUrl.searchParams.get("code")?.trim() ||
    "";
  if (!code || code.length > 4096) {
    return loginError(request, "missing_code");
  }

  const attemptCookie = request.cookies.get(ZHIHU_OAUTH_ATTEMPT_COOKIE)?.value;
  if (!attemptCookie) {
    return loginError(request, "missing_attempt");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return loginError(request, "database_unavailable");

  const nonceHash = hashOAuthValue(attemptCookie);
  const { data: attempt, error: attemptError } = await supabase
    .from("zhihu_oauth_attempts")
    .select("id,state_hash,return_to")
    .eq("nonce_hash", nonceHash)
    .is("consumed_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (attemptError) return loginError(request, "database_error");
  if (!attempt) return loginError(request, "unknown_attempt");

  const attemptRow = attempt as OAuthAttempt;
  const returnedState = request.nextUrl.searchParams.get("state")?.trim() ?? "";
  if (
    returnedState &&
    !secureOAuthHashEqual(
      hashOAuthValue(returnedState),
      attemptRow.state_hash,
    )
  ) {
    return loginError(request, "invalid_state");
  }

  const { data: claimed, error: claimError } = await supabase
    .from("zhihu_oauth_attempts")
    .update({ consumed_at: new Date().toISOString() })
    .eq("id", attemptRow.id)
    .is("consumed_at", null)
    .select("id")
    .maybeSingle();
  if (claimError) return loginError(request, "database_error");
  if (!claimed) return loginError(request, "unknown_attempt");

  let token;
  try {
    token = await exchangeZhihuAuthorizationCode(code);
  } catch (error) {
    console.error(
      "[auth/zhihu] token exchange failed:",
      error instanceof Error ? error.message : "unknown",
    );
    return loginError(request, "token_exchange_failed");
  }

  let profile;
  try {
    profile = await fetchZhihuOAuthProfile(token.accessToken);
  } catch (error) {
    console.error(
      "[auth/zhihu] profile request failed:",
      error instanceof Error ? error.message : "unknown",
    );
    return loginError(request, "profile_failed");
  }

  let session;
  try {
    session = await createZhihuOAuthSession({
      profile,
      accessToken: token.accessToken,
      expiresIn: token.expiresIn,
    });
  } catch (error) {
    console.error(
      "[auth/zhihu] session creation failed:",
      error instanceof Error ? error.message : "unknown",
    );
    return loginError(request, "session_failed");
  }

  const destination = new URL(attemptRow.return_to, request.url);
  destination.searchParams.set("oauth", "success");
  const response = NextResponse.redirect(destination, 303);
  response.cookies.set({
    name: ZHIHU_OAUTH_SESSION_COOKIE,
    value: session.sessionId,
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: session.expiresIn,
    priority: "high",
  });
  clearAttemptCookie(response, request.nextUrl.protocol === "https:");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

