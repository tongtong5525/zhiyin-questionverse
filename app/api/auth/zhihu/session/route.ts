import type { NextRequest } from "next/server";
import { connection, NextResponse } from "next/server";
import {
  ZHIHU_OAUTH_SESSION_COOKIE,
  getZhihuOAuthSession,
} from "@/lib/zhihu-oauth-service";

export async function GET(request: NextRequest) {
  await connection();
  const sessionId = request.cookies.get(ZHIHU_OAUTH_SESSION_COOKIE)?.value;
  const session = await getZhihuOAuthSession(sessionId);
  const response = NextResponse.json(session, {
    status: session.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });

  if (
    session.ok &&
    !session.authenticated &&
    (session.reason === "EXPIRED" || session.reason === "REVOKED")
  ) {
    response.cookies.set({
      name: ZHIHU_OAUTH_SESSION_COOKIE,
      value: "",
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }

  return response;
}
