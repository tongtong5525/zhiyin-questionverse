import { getStore } from "@netlify/blobs";

type EdgeContext = {
  ip?: string;
};

type RateRule = {
  limit: number;
  windowSeconds: number;
};

let rateStore: ReturnType<typeof getStore> | undefined;

function getRateStore() {
  rateStore ??= getStore({
    name: "questionverse-api-rate-limits",
    consistency: "strong",
    region: "ap-southeast-1",
  });
  return rateStore;
}

type MethodRateRules = Partial<Record<"GET" | "POST", RateRule>>;

const rules: Record<string, RateRule | MethodRateRules> = {
  "/api/search": { limit: 20, windowSeconds: 60 },
  "/api/zhihu/question-discovery/recommendations": {
    limit: 5,
    windowSeconds: 60,
  },
  "/api/zhihu/question-discovery/answers": {
    limit: 8,
    windowSeconds: 60,
  },
  "/api/zhihu/question-discovery/quota": {
    limit: 20,
    windowSeconds: 60,
  },
  "/api/zhihu/zhida": {
    POST: { limit: 6, windowSeconds: 300 },
  },
  "/api/questions/resolve": { limit: 10, windowSeconds: 60 },
  "/api/hot": { limit: 10, windowSeconds: 60 },
  "/api/trea-journey": { limit: 30, windowSeconds: 60 },
  "/api/health": { limit: 30, windowSeconds: 60 },
  "/api/live-follow": { limit: 5, windowSeconds: 60 },
  "/api/follows": {
    GET: { limit: 60, windowSeconds: 60 },
    POST: { limit: 10, windowSeconds: 60 },
  },
  "/api/garden": {
    GET: { limit: 60, windowSeconds: 60 },
  },
  "/api/garden/completions": {
    POST: { limit: 10, windowSeconds: 60 },
  },
  "/api/garden/growth": {
    POST: { limit: 30, windowSeconds: 60 },
  },
  "/api/auth/zhihu/start": {
    GET: { limit: 10, windowSeconds: 60 },
  },
  "/api/auth/zhihu/callback": {
    GET: { limit: 10, windowSeconds: 60 },
  },
  "/auth/callback": {
    GET: { limit: 10, windowSeconds: 60 },
  },
  "/api/auth/zhihu/session": {
    GET: { limit: 60, windowSeconds: 60 },
  },
  "/api/oauth/status": {
    GET: { limit: 60, windowSeconds: 60 },
  },
  "/api/auth/zhihu/logout": {
    POST: { limit: 10, windowSeconds: 60 },
  },
};

function getRule(pathname: string, method: string) {
  const rule = rules[pathname];
  if (!rule) return null;
  if ("limit" in rule) return rule;
  return (rule as MethodRateRules)[method as "GET" | "POST"] ?? null;
}

function requestIdentity(request: Request, context: EdgeContext) {
  return (
    context.ip?.trim() ||
    request.headers.get("x-nf-client-connection-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function rateLimited(retryAfter: number) {
  return Response.json(
    {
      ok: false,
      error: {
        code: "RATE_LIMIT",
        message: "请求过于频繁，请稍后再试。",
      },
    },
    {
      status: 429,
      headers: {
        "Cache-Control": "no-store",
        "Retry-After": String(retryAfter),
      },
    },
  );
}

async function consume(
  key: string,
  rule: RateRule,
  windowStart: number,
) {
  const store = getRateStore();
  const retryAfter = Math.max(
    1,
    Math.ceil((windowStart + rule.windowSeconds * 1000 - Date.now()) / 1000),
  );

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const current = await store.getWithMetadata(key, {
      consistency: "strong",
      type: "json",
    });
    const count =
      current &&
      typeof current.data === "object" &&
      current.data &&
      "count" in current.data
        ? Number(current.data.count)
        : 0;

    if (count >= rule.limit) {
      return { limited: true, retryAfter };
    }

    const result = current
      ? await store.setJSON(
          key,
          { count: count + 1 },
          { onlyIfMatch: current.etag },
        )
      : await store.setJSON(
          key,
          { count: 1 },
          { onlyIfNew: true },
        );

    if (result.modified) {
      return { limited: false, retryAfter: 0 };
    }
  }

  return { limited: false, retryAfter: 0 };
}

export default async function apiGuard(
  request: Request,
  context: EdgeContext,
) {
  const url = new URL(request.url);
  const rule = getRule(url.pathname, request.method);
  if (!rule) return;
  console.info("[api-guard] checking", url.pathname);

  const windowStart =
    Math.floor(Date.now() / (rule.windowSeconds * 1000)) *
    rule.windowSeconds *
    1000;
  const identity = encodeURIComponent(requestIdentity(request, context));
  const pathname = url.pathname.replaceAll("/", "-");
  const key = `${pathname}:${identity}:${windowStart}`;

  try {
    const result = await consume(key, rule, windowStart);
    if (result.limited) {
      return rateLimited(result.retryAfter);
    }
  } catch (error) {
    console.error(
      "[api-guard] rate-limit store unavailable",
      error instanceof Error ? error.message : String(error),
    );
    // Preserve the product if the platform limiter is temporarily unavailable.
  }
}

export const config = {
  path: [
    "/api/search",
    "/api/zhihu/question-discovery/recommendations",
    "/api/zhihu/question-discovery/answers",
    "/api/zhihu/question-discovery/quota",
    "/api/zhihu/zhida",
    "/api/questions/resolve",
    "/api/hot",
    "/api/trea-journey",
    "/api/health",
    "/api/live-follow",
    "/api/follows",
    "/api/garden",
    "/api/garden/completions",
    "/api/garden/growth",
    "/api/auth/zhihu/start",
    "/api/auth/zhihu/callback",
    "/auth/callback",
    "/api/auth/zhihu/session",
    "/api/oauth/status",
    "/api/auth/zhihu/logout",
  ],
};
