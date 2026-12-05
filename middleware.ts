import { NextResponse, type NextRequest } from "next/server";
import {
  isForbiddenTraeAliasPath,
  isRetiredEpochRuntimePath,
} from "./lib/trea-path-guard";

const staticRuntimeAsset =
  /\.(?:css|gif|glb|gltf|hdr|ico|jpe?g|js|json|mjs|mp3|mp4|png|svg|wasm|webp|woff2)$/i;

function retiredPage() {
  return new NextResponse(
    `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>旧版场景已停用</title>
    <style>
      html,body{height:100%;margin:0;background:#03050b;color:#f2ece1;font-family:"Microsoft YaHei",sans-serif}
      main{min-height:100%;display:grid;place-content:center;padding:32px;text-align:center}
      h1{font-family:"Songti SC",serif;font-weight:300;font-size:clamp(28px,5vw,52px)}
      p{max-width:560px;color:#9aa3b7;line-height:1.9}
      a{color:#e7ca92}
    </style>
  </head>
  <body>
    <main>
      <h1>旧版场景已停用</h1>
      <p>该旧版运行入口不再对外提供。时代回声请从当前问题的正式观点速览进入，并使用 v2 场景。</p>
      <p><a href="/overview">返回观点速览</a></p>
    </main>
  </body>
</html>`,
    {
      status: 410,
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

export const runtime = "experimental-edge";

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (
    isForbiddenTraeAliasPath(pathname) ||
    isRetiredEpochRuntimePath(pathname)
  ) {
    return retiredPage();
  }

  if (
    pathname.startsWith("/trea-runtime/") &&
    staticRuntimeAsset.test(pathname)
  ) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.replace(/^\/trea-runtime\//, "/trea/");
    return NextResponse.rewrite(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/trae/:path*", "/trea/:path*", "/trea-runtime/:path*"],
};
