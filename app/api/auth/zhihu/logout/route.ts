import type { NextRequest } from "next/server";
import { connection, NextResponse } from "next/server";
import {
  ZHIHU_OAUTH_SESSION_COOKIE,
  revokeZhihuOAuthSession,
} from "@/lib/zhihu-oauth-service";

export async function POST(request: NextRequest) {
  await connection();
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_ORIGIN" } },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const sessionId = request.cookies.get(ZHIHU_OAUTH_SESSION_COOKIE)?.value;
  try {
    await revokeZhihuOAuthSession(sessionId ?? null);
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "SESSION_REVOKE_FAILED" } },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set({
    name: ZHIHU_OAUTH_SESSION_COOKIE,
    value: "",
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
