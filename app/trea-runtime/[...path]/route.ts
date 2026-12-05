import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { isRetiredEpochRuntimePath } from "@/lib/trea-path-guard";

const contentTypes: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

function notFound() {
  return new Response("Not found", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

function retired() {
  return new Response(
    "<!doctype html><html lang=\"zh-CN\"><meta charset=\"utf-8\"><title>旧版场景已停用</title><body><main><h1>旧版场景已停用</h1><p>该旧版运行入口不再对外提供。</p><a href=\"/overview\">返回观点速览</a></main></body></html>",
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

export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const segments = (await params).path ?? [];
  if (
    segments.length === 0 ||
    segments.some(
      (segment) =>
        !segment ||
        segment === "." ||
        segment === ".." ||
        segment.includes("/") ||
        segment.includes("\\"),
    )
  ) {
    return notFound();
  }
  if (
    isRetiredEpochRuntimePath(
      `/trea-runtime/${segments.join("/")}`,
    )
  ) {
    return retired();
  }

  const runtimeRoot = path.resolve(process.cwd(), "public", "trea");
  const filePath = path.resolve(runtimeRoot, ...segments);
  if (!filePath.startsWith(`${runtimeRoot}${path.sep}`)) {
    return notFound();
  }

  const extension = path.extname(filePath).toLocaleLowerCase("en-US");
  const contentType = contentTypes[extension];
  if (!contentType) {
    return notFound();
  }

  try {
    const file = await readFile(filePath);
    const cacheControl =
      extension === ".html"
        ? "no-store"
        : "public, max-age=60, s-maxage=300, stale-while-revalidate=3600";
    const etag = `"${createHash("sha1")
      .update(file)
      .digest("base64url")
      .slice(0, 16)}"`;
    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, {
        status: 304,
        headers: {
          "Cache-Control": cacheControl,
          ETag: etag,
          Vary: "Accept-Encoding",
        },
      });
    }
    return new Response(file, {
      status: 200,
      headers: {
        "Cache-Control": cacheControl,
        "Content-Type": contentType,
        ETag: etag,
        Vary: "Accept-Encoding",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return notFound();
  }
}
