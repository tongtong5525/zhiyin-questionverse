import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { appendJourneyQuestion } from "./journey-query";
import {
  normalizeQuestionText,
  readSearchParam,
} from "./question-identity";
import { resolveQuestionPageContext } from "./question-page-context";

function identityError(
  code: string,
  message: string,
  status: number,
) {
  return new NextResponse(
    `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>问题身份未通过｜知因</title>
    <style>
      html,body{min-height:100%;margin:0;background:#03050b;color:#f2ece1;font-family:"Microsoft YaHei",sans-serif}
      main{min-height:100vh;display:grid;place-content:center;gap:18px;padding:32px;text-align:center}
      span{color:#c7a66a;font-size:12px;letter-spacing:.18em}
      h1{margin:0;font-family:"Songti SC",serif;font-weight:300;font-size:clamp(30px,5vw,54px)}
      p{max-width:600px;margin:0;color:#a8afbf;line-height:1.9}
      a{color:#e7ca92}
    </style>
  </head>
  <body>
    <main>
      <span>QUESTION IDENTITY COULD NOT VERIFY</span>
      <h1>问题身份校验未通过</h1>
      <p>${message.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</p>
      <p>页面不会静默切换到另一条问题记录。请从搜索结果、观点速览或任意门重新进入。</p>
      <a href="/explore">返回问题入口</a>
      <small>${code}</small>
    </main>
  </body>
</html>`,
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
        "Content-Type": "text/html; charset=utf-8",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}

export async function redirectLegacyQuestion(
  request: NextRequest,
  destination: string,
) {
  const params = request.nextUrl.searchParams;
  const q = normalizeQuestionText(
    readSearchParam(params.get("q") ?? undefined),
  );
  const questionId = readSearchParam(
    params.get("questionId") ?? undefined,
  );
  if (!q && !questionId) {
    return identityError(
      "QUESTION_ID_REQUIRED",
      "旧入口缺少当前问题身份，请从正式探索页面重新进入。",
      400,
    );
  }

  const resolved = await resolveQuestionPageContext({
    q,
    questionId,
    createWhenNoId: false,
  });
  if (resolved.error) {
    return identityError(
      resolved.error.code,
      resolved.error.message,
      resolved.error.code === "QUESTION_ID_MISMATCH" ? 409 : 503,
    );
  }
  if (!resolved.q || !resolved.questionId) {
    return identityError(
      "QUESTION_ID_REQUIRED",
      "旧入口没有解析出可验证的问题身份。",
      400,
    );
  }

  return NextResponse.redirect(
    new URL(
      appendJourneyQuestion(destination, resolved.q, resolved.questionId),
      request.url,
    ),
    307,
  );
}
