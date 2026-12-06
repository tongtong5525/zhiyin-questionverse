import type { NextRequest } from "next/server";
import { connection, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  ZHIHU_OAUTH_ATTEMPT_COOKIE,
  ZHIHU_OAUTH_ATTEMPT_SECONDS,
  createOAuthRandomValue,
  createZhihuAuthorizeUrl,
  hashOAuthValue,
  isZhihuOAuthConfigured,
} from "@/lib/zhihu-oauth-service";
import { sanitizeZhihuOAuthReturnTo } from "@/lib/zhihu-oauth-protocol";

function loginError(request: NextRequest, code: string) {
  const url = new URL("/login", request.url);
  url.searchParams.set("error", code);
  return NextResponse.redirect(url, 303);
}

export async function GET(request: NextRequest) {
  await connection();
  if (!isZhihuOAuthConfigured()) {
    return loginError(request, "not_configured");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return loginError(request, "database_unavailable");
  }

  const state = createOAuthRandomValue();
  const nonce = createOAuthRandomValue();
  const returnTo = sanitizeZhihuOAuthReturnTo(
    request.nextUrl.searchParams.get("returnTo"),
  );
  const expiresAt = new Date(
    Date.now() + ZHIHU_OAUTH_ATTEMPT_SECONDS * 1000,
  ).toISOString();

  const { error } = await supabase.from("zhihu_oauth_attempts").insert({
    state_hash: hashOAuthValue(state),
    nonce_hash: hashOAuthValue(nonce),
    return_to: returnTo,
    expires_at: expiresAt,
  });
  if (error) {
    return loginError(request, "database_error");
  }

  const authorizeUrl = createZhihuAuthorizeUrl(state);
  if (!authorizeUrl) {
    return loginError(request, "not_configured");
  }

  const response = NextResponse.redirect(authorizeUrl, 303);
  response.cookies.set({
    name: ZHIHU_OAUTH_ATTEMPT_COOKIE,
    value: nonce,
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: ZHIHU_OAUTH_ATTEMPT_SECONDS,
    priority: "high",
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
