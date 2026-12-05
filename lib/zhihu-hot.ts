import "server-only";

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type {
  HotErrorCode,
  HotCategoryId,
  HotTopic,
  HotTopicsResponse,
} from "./hot-types";
import {
  hotFallbackRetrievedAt,
  hotFallbackTopics,
} from "./hot-fallback";
import { resolveZhihuCliPath } from "./zhihu-cli";

const execFileAsync = promisify(execFile);
const CACHE_TTL_MS = 3 * 60 * 1000;

type RawHotPayload = {
  Code?: number;
  Message?: string;
  Data?: {
    Total?: number;
    Items?: {
      Title?: string;
      Summary?: string;
      Url?: string;
      ThumbnailUrl?: string;
    }[];
  };
  ok?: boolean;
  error?: {
    code?: string;
    message?: string;
    action_url?: string;
  };
};

let cached:
  | {
      expiresAt: number;
      value: Extract<HotTopicsResponse, { ok: true }>;
    }
  | undefined;

export class ZhihuHotError extends Error {
  code: HotErrorCode;
  actionUrl?: string;

  constructor(
    code: ZhihuHotError["code"],
    message: string,
    actionUrl?: string,
  ) {
    super(message);
    this.name = "ZhihuHotError";
    this.code = code;
    this.actionUrl = actionUrl;
  }
}

function cleanText(value = "") {
  return value
    .replace(/\[图片\]/g, "")
    .replace(/\[视频\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanUrl(value = "") {
  try {
    const url = new URL(value);
    url.searchParams.delete("utm_medium");
    url.searchParams.delete("utm_source");
    return url.toString();
  } catch {
    return value;
  }
}

function classifyTopic(title: string, summary: string): HotCategoryId {
  const text = `${title} ${summary}`;

  if (/(韩国|美国|日本|欧洲|德国|英国|法国|国际|外交)/.test(text)) {
    return "international";
  }
  if (/(政策|政府|法律|法院|监管|公共|社会|市政|裁员|劳动)/.test(text)) {
    return "public";
  }
  if (/(AI|人工智能|显卡|芯片|腾讯|苹果|手机|汽车|科技|大模型|软件)/i.test(text)) {
    return "tech";
  }
  if (/(电影|电视剧|综艺|明星|演员|导演|偶像|短剧|音乐|文学|文化)/.test(text)) {
    return "entertainment";
  }
  if (/(游戏|足球|篮球|乒乓|体育|电竞|GTA|主机)/i.test(text)) {
    return "sports";
  }
  if (/(教育|学校|教师|老师|大学|考研|学生|学习)/.test(text)) {
    return "education";
  }
  if (/(北京|上海|广州|深圳|武汉|杭州|成都|南京|西安|重庆|天津|本地|城市)/.test(text)) {
    return "city";
  }
  if (/(消费|价格|品牌|咖啡|书店|饮料|食品|购物|生活)/.test(text)) {
    return "life";
  }

  return "other";
}

function normalize(payload: RawHotPayload): HotTopic[] {
  return (payload.Data?.Items ?? []).map((item, index) => {
    const title = cleanText(item.Title);
    const summary = cleanText(item.Summary);
    return {
      id: `${index + 1}-${cleanUrl(item.Url)}`,
      rank: index + 1,
      title,
      summary,
      url: cleanUrl(item.Url),
      thumbnailUrl: item.ThumbnailUrl ?? "",
      category: classifyTopic(title, summary),
    };
  });
}

function isHotErrorCode(value: string): value is HotErrorCode {
  return [
    "CLI_UNAVAILABLE",
    "CLI_BLOCKED",
    "AUTH_REQUIRED",
    "AUTH_INVALID",
    "RATE_LIMIT",
    "QUOTA_EXCEEDED",
    "NETWORK_ERROR",
    "TIMEOUT",
    "UPSTREAM_ERROR",
  ].includes(value);
}

function payloadError(payload: RawHotPayload) {
  if (payload.ok === false && payload.error?.code) {
    const code = isHotErrorCode(payload.error.code)
      ? payload.error.code
      : "UPSTREAM_ERROR";
    return new ZhihuHotError(
      code,
      payload.error.message || "知乎热榜读取失败。",
      payload.error.action_url,
    );
  }

  if (payload.Code === 30001) {
    return new ZhihuHotError(
      "RATE_LIMIT",
      "知乎热榜请求过于频繁，请稍后再试。",
    );
  }

  if (payload.Code === 30002) {
    return new ZhihuHotError(
      "QUOTA_EXCEEDED",
      "知乎热榜今日额度已用完。",
    );
  }

  if (payload.Code === 20001) {
    return new ZhihuHotError(
      "AUTH_INVALID",
      "知乎热榜鉴权失败，请更新服务端 Access Secret。",
    );
  }

  if (payload.Code && payload.Code !== 0) {
    return new ZhihuHotError(
      "UPSTREAM_ERROR",
      payload.Message || "知乎热榜服务暂时不可用。",
    );
  }

  return null;
}

function classifyError(error: unknown): ZhihuHotError {
  if (error instanceof ZhihuHotError) {
    return error;
  }

  const candidate = error as {
    code?: string;
    killed?: boolean;
    signal?: string;
    name?: string;
    stdout?: string;
    syscall?: string;
  };

  if (
    candidate.syscall === "spawn" &&
    ["UNKNOWN", "EACCES", "EPERM"].includes(candidate.code ?? "")
  ) {
    return new ZhihuHotError(
      "CLI_BLOCKED",
      "知乎 CLI 被系统应用程序控制策略阻止。",
    );
  }

  if (
    candidate.killed ||
    candidate.signal === "SIGTERM" ||
    candidate.name === "TimeoutError"
  ) {
    return new ZhihuHotError("TIMEOUT", "知乎热榜读取超时。");
  }

  if (candidate.stdout) {
    try {
      const payload = JSON.parse(candidate.stdout) as RawHotPayload;
      if (payload.Code === 30001) {
        return new ZhihuHotError("RATE_LIMIT", "知乎热榜请求过于频繁。");
      }
      if (payload.Code === 20001) {
        return new ZhihuHotError("AUTH_INVALID", "知乎热榜鉴权失败。");
      }
    } catch {
      // Fall through to a network error without exposing raw process output.
    }
  }

  return new ZhihuHotError("NETWORK_ERROR", "暂时无法连接知乎热榜。");
}

export async function fetchHotTopics(force = false) {
  if (!force && cached && cached.expiresAt > Date.now()) {
    return {
      ...cached.value,
      cached: true,
      source: "cache",
      degraded: false,
    };
  }

  try {
    const payload = await requestHotTopics();
    const error = payloadError(payload);
    if (error) {
      throw error;
    }
    const topics = normalize(payload);
    if (topics.length === 0) {
      throw new ZhihuHotError("UPSTREAM_ERROR", "知乎热榜暂时没有内容。");
    }

    const value: Extract<HotTopicsResponse, { ok: true }> = {
      ok: true,
      retrievedAt: new Date().toISOString(),
      topics,
      cached: false,
      source: "live",
      degraded: false,
    };
    cached = { expiresAt: Date.now() + CACHE_TTL_MS, value };
    return value;
  } catch (error) {
    const hotError = classifyError(error);
    if (hotFallbackTopics.length > 0) {
      return {
        ok: true,
        retrievedAt: hotFallbackRetrievedAt,
        topics: hotFallbackTopics,
        cached: true,
        source: "fallback",
        degraded: true,
        warning: {
          code: hotError.code,
          message: hotError.message,
        },
      };
    }
    throw hotError;
  }
}

async function requestHotTopics(): Promise<RawHotPayload> {
  const cliPath = resolveZhihuCliPath();
  const accessSecret = process.env.ZHIHU_ACCESS_SECRET?.trim();
  let cliError: unknown;

  if (accessSecret) {
    return requestHotTopicsWithHttp(accessSecret);
  }

  if (cliPath) {
    try {
      return await requestHotTopicsWithCli(cliPath);
    } catch (error) {
      cliError = error;
    }
  }

  if (cliError) {
    throw cliError;
  }

  throw new ZhihuHotError(
    "CLI_UNAVAILABLE",
    "当前服务端没有知乎热榜凭证。",
  );
}

async function requestHotTopicsWithCli(
  cliPath: string,
): Promise<RawHotPayload> {
  const { stdout } = await execFileAsync(
    cliPath,
    ["hot", "--limit", "10"],
    {
      windowsHide: true,
      timeout: 20_000,
      maxBuffer: 5 * 1024 * 1024,
      env: process.env,
    },
  );
  return JSON.parse(stdout) as RawHotPayload;
}

async function requestHotTopicsWithHttp(
  accessSecret: string,
): Promise<RawHotPayload> {
  const response = await fetch(
    "https://developer.zhihu.com/api/v1/content/hot_list?Limit=10",
    {
      headers: {
        Authorization: `Bearer ${accessSecret}`,
        "X-Request-Timestamp": String(Math.floor(Date.now() / 1000)),
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    },
  );

  if (response.status === 401 || response.status === 403) {
    throw new ZhihuHotError("AUTH_INVALID", "知乎热榜鉴权失败。");
  }
  if (response.status === 429) {
    throw new ZhihuHotError("RATE_LIMIT", "知乎热榜请求过于频繁。");
  }
  if (!response.ok) {
    throw new ZhihuHotError("UPSTREAM_ERROR", "知乎热榜服务暂时不可用。");
  }

  return (await response.json()) as RawHotPayload;
}
