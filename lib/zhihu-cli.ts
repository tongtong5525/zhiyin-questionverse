import "server-only";

import { execFile } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type {
  LiveSearchErrorCode,
  LiveSearchSuccess,
} from "./live-search-types";
import { normalizeQuestionText } from "./question-identity";
import { searchKnowledgeWithProvider } from "./search-knowledge";
import { normalizeSearchItem } from "./zhihu-search-contract";

const execFileAsync = promisify(execFile);
const CACHE_TTL_MS = 5 * 60 * 1000;
const PERSISTED_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 50;
const MAX_QUERY_LENGTH = 100;
const MAX_RESULTS = 10;
const SEARCH_CACHE_FILE = path.join(
  process.env.QUESTIONVERSE_CACHE_DIR ??
    path.join(process.cwd(), ".cache", "questionverse"),
  "zhihu-search-cache.json",
);

type RawSearchItem = {
  AuthorAvatar?: unknown;
  AuthorBadge?: unknown;
  AuthorBadgeText?: unknown;
  AuthorName?: unknown;
  AuthorSignature?: unknown;
  AuthorityLevel?: unknown;
  CommentCount?: unknown;
  CommentInfoList?: unknown;
  ContentID?: unknown;
  ContentText?: unknown;
  ContentType?: unknown;
  CreateTime?: unknown;
  EditTime?: unknown;
  Headline?: unknown;
  RankingScore?: unknown;
  Title?: unknown;
  Url?: unknown;
  VoteUpCount?: unknown;
};

type RawSearchPayload = {
  Code?: number;
  Message?: string;
  RequestId?: string;
  Data?: {
    Items?: RawSearchItem[];
    SearchHashId?: string;
  };
  ok?: boolean;
  error?: {
    code?: string;
    message?: string;
    action_url?: string;
  };
};

type CacheEntry = {
  expiresAt: number;
  persistedExpiresAt?: number;
  value: Omit<LiveSearchSuccess, "meta"> & {
    meta: Omit<LiveSearchSuccess["meta"], "cached">;
  };
};

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<LiveSearchSuccess>>();
let persistedCacheReady: Promise<void> | undefined;
let persistQueue: Promise<void> = Promise.resolve();

export class ZhihuSearchError extends Error {
  code: LiveSearchErrorCode;
  actionUrl?: string;
  requestId?: string;

  constructor(
    code: LiveSearchErrorCode,
    message: string,
    options: { actionUrl?: string; requestId?: string } = {},
  ) {
    super(message);
    this.name = "ZhihuSearchError";
    this.code = code;
    this.actionUrl = options.actionUrl;
    this.requestId = options.requestId;
  }
}

export function resolveZhihuCliPath() {
  const localAppData = process.platform === "win32" ? process.env.LOCALAPPDATA : undefined;
  const packagedCodexCliCandidates = localAppData
    ? (() => {
        const packagesRoot = path.join(localAppData, "Packages");
        if (!existsSync(packagesRoot)) return [];

        try {
          return readdirSync(packagesRoot, { withFileTypes: true })
            .filter(
              (entry) =>
                entry.isDirectory() && entry.name.startsWith("OpenAI.Codex_"),
            )
            .map((entry) =>
              path.join(
                packagesRoot,
                entry.name,
                "LocalCache",
                "Local",
                "ZhihuCLI",
                "current",
                "zhihu-cli.exe",
              ),
            );
        } catch {
          return [];
        }
      })()
    : [];
  const candidates = [
    process.env.ZHIHU_CLI_PATH,
    localAppData
      ? path.join(localAppData, "ZhihuCLI", "current", "zhihu-cli.exe")
      : undefined,
    ...packagedCodexCliCandidates,
    path.join(
      process.env.XDG_DATA_HOME ?? path.join(homedir(), ".local", "share"),
      "zhihu-cli",
      "current",
      "zhihu-cli",
    ),
  ].filter((candidate): candidate is string => Boolean(candidate));

  return candidates.find((candidate) => existsSync(candidate));
}

export function getZhihuProviderStatus() {
  const cliAvailable = Boolean(resolveZhihuCliPath());
  const httpCredentialConfigured = Boolean(
    process.env.ZHIHU_ACCESS_SECRET?.trim(),
  );

  return {
    cliAvailable,
    httpCredentialConfigured,
    configured: cliAvailable || httpCredentialConfigured,
  };
}

function parseJsonOutput(stdout: string): RawSearchPayload {
  try {
    return JSON.parse(stdout) as RawSearchPayload;
  } catch {
    throw new ZhihuSearchError(
      "UPSTREAM_ERROR",
      "知乎搜索返回了无法解析的数据。",
    );
  }
}

function payloadError(payload: RawSearchPayload) {
  if (payload.ok === false && payload.error?.code) {
    const code =
      payload.error.code === "AUTH_REQUIRED"
        ? "AUTH_REQUIRED"
        : payload.error.code === "AUTH_INVALID"
          ? "AUTH_INVALID"
          : payload.error.code === "NETWORK_ERROR"
            ? "NETWORK_ERROR"
            : payload.error.code === "TIMEOUT"
              ? "TIMEOUT"
              : "UPSTREAM_ERROR";

    return new ZhihuSearchError(
      code,
      payload.error.message || "知乎搜索失败。",
      { actionUrl: payload.error.action_url },
    );
  }

  if (payload.Code === 30001) {
    return new ZhihuSearchError(
      "RATE_LIMIT",
      "知乎搜索请求过于频繁，请稍后再试。",
      { requestId: payload.RequestId },
    );
  }

  if (payload.Code === 30002) {
    return new ZhihuSearchError(
      "QUOTA_EXCEEDED",
      "知乎搜索额度已用完，请到开放平台查看恢复时间。",
      { requestId: payload.RequestId },
    );
  }

  if (payload.Code === 20001) {
    return new ZhihuSearchError(
      "AUTH_INVALID",
      "知乎开放平台鉴权失败，请更新服务端 Access Secret。",
      { requestId: payload.RequestId },
    );
  }

  if (payload.Code === 10001) {
    return new ZhihuSearchError(
      "INVALID_QUERY",
      "知乎搜索不接受当前问题，请换一种问法。",
      { requestId: payload.RequestId },
    );
  }

  if (payload.Code && payload.Code !== 0) {
    return new ZhihuSearchError(
      "UPSTREAM_ERROR",
      payload.Message || "知乎搜索服务暂时不可用。",
      { requestId: payload.RequestId },
    );
  }

  return null;
}

function classifyExecutionError(error: unknown) {
  if (error instanceof ZhihuSearchError) {
    return error;
  }

  const candidate = error as {
    killed?: boolean;
    signal?: string;
    code?: string;
    name?: string;
    stdout?: string;
    syscall?: string;
  };

  if (
    candidate.syscall === "spawn" &&
    ["UNKNOWN", "EACCES", "EPERM"].includes(candidate.code ?? "")
  ) {
    return new ZhihuSearchError(
      "CLI_BLOCKED",
      "知乎 CLI 被系统应用程序控制策略阻止。",
    );
  }

  if (
    candidate.killed ||
    candidate.signal === "SIGTERM" ||
    candidate.name === "TimeoutError"
  ) {
    return new ZhihuSearchError("TIMEOUT", "知乎搜索超时，请稍后重试。");
  }

  if (candidate.stdout) {
    try {
      const parsedError = payloadError(parseJsonOutput(candidate.stdout));
      if (parsedError) {
        return parsedError;
      }
    } catch (parseError) {
      if (parseError instanceof ZhihuSearchError) {
        return parseError;
      }
    }
  }

  if (candidate.code === "ENOENT") {
    return new ZhihuSearchError(
      "CLI_UNAVAILABLE",
      "当前运行环境找不到知乎 CLI。",
    );
  }

  return new ZhihuSearchError(
    "NETWORK_ERROR",
    "无法连接知乎搜索服务，请检查网络后重试。",
  );
}

function isFresh(entry: CacheEntry | undefined) {
  return Boolean(entry && entry.expiresAt > Date.now());
}

function canonicalSearchQuery(value: string) {
  return normalizeQuestionText(value);
}

function searchCacheKey(value: string) {
  return canonicalSearchQuery(value).toLocaleLowerCase("zh-CN");
}

async function hydratePersistedCache() {
  if (!persistedCacheReady) {
    persistedCacheReady = (async () => {
      try {
        const raw = await readFile(SEARCH_CACHE_FILE, "utf8");
        const parsed = JSON.parse(raw) as {
          version?: number;
          entries?: Record<string, CacheEntry>;
        };
        if (parsed.version !== 2 || !parsed.entries) return;

        for (const [key, entry] of Object.entries(parsed.entries)) {
          if (
            entry &&
            typeof entry.expiresAt === "number" &&
            entry.expiresAt > Date.now() &&
            entry.value?.ok === true &&
            Array.isArray(entry.value.items)
          ) {
            cache.set(key, entry);
          }
        }
      } catch {
        // A missing or corrupt cache is equivalent to a cold start.
      }
    })();
  }

  await persistedCacheReady;
}

function schedulePersistCache() {
  const entries = Object.fromEntries(
    [...cache.entries()]
      .map(([key, entry]) => [
        key,
        {
          ...entry,
          expiresAt:
            entry.persistedExpiresAt ?? entry.expiresAt,
        },
      ] as const)
      .filter(([, entry]) => entry.expiresAt > Date.now()),
  );

  persistQueue = persistQueue
    .then(async () => {
      await mkdir(path.dirname(SEARCH_CACHE_FILE), { recursive: true });
      await writeFile(
        SEARCH_CACHE_FILE,
        JSON.stringify({ version: 2, entries }),
        "utf8",
      );
    })
    .catch(() => {
      // Search remains available when the runtime filesystem is read-only.
    });
}

function isZhihuSource(value?: string) {
  if (!value) {
    return false;
  }

  try {
    const hostname = new URL(value).hostname.toLocaleLowerCase("en-US");
    return hostname === "zhihu.com" || hostname.endsWith(".zhihu.com");
  } catch {
    return false;
  }
}

function canUseGlobalFallback(error: ZhihuSearchError) {
  return [
    "RATE_LIMIT",
    "QUOTA_EXCEEDED",
    "NETWORK_ERROR",
    "TIMEOUT",
    "UPSTREAM_ERROR",
  ].includes(error.code);
}

export function isLiveSearchQueryValid(query: string) {
  return query.trim().length >= 2 && query.trim().length <= MAX_QUERY_LENGTH;
}

function buildSearchSuccess(
  query: string,
  payload: RawSearchPayload,
  provider: "zhihu" | "global",
): LiveSearchSuccess {
  const items = (payload.Data?.Items ?? [])
    .map(normalizeSearchItem)
    .filter((item) => Boolean(item.raw.Url && item.url));
  if (items.length === 0) {
    throw new ZhihuSearchError(
      "EMPTY_RESULTS",
      "没有找到可展示的知乎内容，可以换一种问法再试。",
    );
  }

  const value: CacheEntry["value"] = {
    ok: true,
    query,
    retrievedAt: new Date().toISOString(),
    items,
    meta: {
      count: items.length,
      searchHashId: payload.Data?.SearchHashId ?? "",
      provider,
    },
  };

  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) {
      cache.delete(oldestKey);
    }
  }

  const persistedExpiresAt = Date.now() + PERSISTED_CACHE_TTL_MS;
  cache.set(searchCacheKey(query), {
    expiresAt: Date.now() + CACHE_TTL_MS,
    persistedExpiresAt,
    value,
  });
  schedulePersistCache();

  return {
    ...value,
    meta: { ...value.meta, cached: false },
  };
}

export async function searchZhihuLive(
  rawQuery: string,
  options: { refresh?: boolean } = {},
): Promise<LiveSearchSuccess> {
  const query = rawQuery.trim();
  await hydratePersistedCache();
  const cacheKey = searchCacheKey(query);

  if (!isLiveSearchQueryValid(query)) {
    throw new ZhihuSearchError(
      "INVALID_QUERY",
      `请输入 2–${MAX_QUERY_LENGTH} 个字的问题或关键词。`,
    );
  }

  const cached = cache.get(cacheKey);
  if (!options.refresh && cached && isFresh(cached)) {
    return {
      ...cached.value,
      meta: { ...cached.value.meta, cached: true },
    };
  }

  const pending = inFlight.get(cacheKey);
  if (pending) {
    return pending;
  }

  const request = executeSearch(query).finally(() => {
    inFlight.delete(cacheKey);
  });
  inFlight.set(cacheKey, request);

  return request;
}

export async function searchZhihuWithKnowledgeLive(
  rawQuery: string,
  options: { refresh?: boolean } = {},
): Promise<LiveSearchSuccess> {
  return searchKnowledgeWithProvider(
    rawQuery,
    {
      kind: "keyword",
      search: (query, searchOptions) =>
        searchZhihuLive(query, { refresh: searchOptions.refresh }),
    },
    options,
  );
}

async function executeSearch(query: string): Promise<LiveSearchSuccess> {
  const cliPath = resolveZhihuCliPath();
  const accessSecret = process.env.ZHIHU_ACCESS_SECRET?.trim();
  let payload: RawSearchPayload | undefined;
  let primaryError: ZhihuSearchError | undefined;

  if (accessSecret) {
    try {
      payload = await searchWithHttp(query, accessSecret);
    } catch (error) {
      primaryError = classifyExecutionError(error);
    }
  } else if (cliPath) {
    try {
      payload = await searchWithCli(cliPath, query);
    } catch (error) {
      primaryError = classifyExecutionError(error);
    }
  }

  if (!payload) {
    if (primaryError?.code === "CLI_BLOCKED" && !accessSecret) {
      throw new ZhihuSearchError(
        "CLI_BLOCKED",
        "知乎 CLI 被系统应用程序控制策略阻止，服务端也未配置知乎凭证。",
      );
    }

    throw (
      primaryError ??
      new ZhihuSearchError(
        "CLI_UNAVAILABLE",
        "当前服务端没有配置知乎 CLI 或知乎凭证。",
      )
    );
  }

  try {
    const error = payloadError(payload);
    if (error) {
      throw error;
    }

    return buildSearchSuccess(query, payload, "zhihu");
  } catch (error) {
    const primaryError = classifyExecutionError(error);
    if (
      accessSecret &&
      canUseGlobalFallback(primaryError)
    ) {
      try {
        const fallbackPayload = await searchGlobalWithHttp(
          query,
          accessSecret,
        );
        const zhihuItems = (fallbackPayload.Data?.Items ?? []).filter(
          (item) =>
            typeof item.Url === "string" && isZhihuSource(item.Url),
        );
        if (zhihuItems.length > 0) {
          return buildSearchSuccess(
            query,
            {
              ...fallbackPayload,
              Data: { ...fallbackPayload.Data, Items: zhihuItems },
            },
            "global",
          );
        }
      } catch {
        // Preserve the primary search error when global search also fails.
      }
    }

    if (
      cliPath &&
      !accessSecret &&
      canUseGlobalFallback(primaryError)
    ) {
      try {
        const fallbackPayload = await searchWithGlobalCli(cliPath, query);
        const zhihuItems = (fallbackPayload.Data?.Items ?? []).filter(
          (item) =>
            typeof item.Url === "string" && isZhihuSource(item.Url),
        );
        if (zhihuItems.length > 0) {
          return buildSearchSuccess(
            query,
            {
              ...fallbackPayload,
              Data: { ...fallbackPayload.Data, Items: zhihuItems },
            },
            "global",
          );
        }
      } catch {
        // Preserve the primary search error when the backup channel also fails.
      }
    }

    throw primaryError;
  }
}

async function searchWithCli(cliPath: string, query: string) {
  const { stdout } = await execFileAsync(
    cliPath,
    [
      "search",
      "zhihu",
      "--query",
      query,
      "--count",
      String(MAX_RESULTS),
    ],
    {
      windowsHide: true,
      timeout: 20_000,
      maxBuffer: 5 * 1024 * 1024,
      env: process.env,
    },
  );

  return parseJsonOutput(stdout);
}

async function searchWithGlobalCli(cliPath: string, query: string) {
  const fallbackQuery = /知乎/u.test(query) ? query : `${query} 知乎`;
  const { stdout } = await execFileAsync(
    cliPath,
    [
      "search",
      "global",
      "--query",
      fallbackQuery,
      "--count",
      String(MAX_RESULTS),
    ],
    {
      windowsHide: true,
      timeout: 20_000,
      maxBuffer: 5 * 1024 * 1024,
      env: process.env,
    },
  );

  return parseJsonOutput(stdout);
}

async function searchWithHttp(query: string, accessSecret: string) {
  const url = new URL(
    "https://developer.zhihu.com/api/v1/content/zhihu_search",
  );
  url.searchParams.set("Query", query);
  url.searchParams.set("Count", String(MAX_RESULTS));

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessSecret}`,
      "X-Request-Timestamp": String(Math.floor(Date.now() / 1000)),
      "Content-Type": "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });

  const body = await response.text();

  if (response.status === 401 || response.status === 403) {
    throw new ZhihuSearchError(
      "AUTH_INVALID",
      "知乎开放平台鉴权失败，请更新服务端 Access Secret。",
    );
  }

  if (response.status === 429) {
    throw new ZhihuSearchError(
      "RATE_LIMIT",
      "知乎搜索请求过于频繁，请稍后再试。",
    );
  }

  const payload = parseJsonOutput(body);
  const error = payloadError(payload);

  if (error) {
    throw error;
  }

  if (!response.ok) {
    throw new ZhihuSearchError(
      "UPSTREAM_ERROR",
      "知乎搜索服务返回了异常状态。",
    );
  }

  return payload;
}

async function searchGlobalWithHttp(
  query: string,
  accessSecret: string,
) {
  const url = new URL(
    "https://developer.zhihu.com/api/v1/content/global_search",
  );
  url.searchParams.set(
    "Query",
    /知乎/u.test(query) ? query : `${query} 知乎`,
  );
  url.searchParams.set("Count", String(MAX_RESULTS));

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessSecret}`,
      "X-Request-Timestamp": String(Math.floor(Date.now() / 1000)),
      "Content-Type": "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });

  const body = await response.text();

  if (response.status === 401 || response.status === 403) {
    throw new ZhihuSearchError(
      "AUTH_INVALID",
      "知乎开放平台鉴权失败，请更新服务端 Access Secret。",
    );
  }

  if (response.status === 429) {
    throw new ZhihuSearchError(
      "RATE_LIMIT",
      "全网搜索请求过于频繁，请稍后再试。",
    );
  }

  const payload = parseJsonOutput(body);
  const error = payloadError(payload);
  if (error) {
    throw error;
  }

  if (!response.ok) {
    throw new ZhihuSearchError(
      "UPSTREAM_ERROR",
      "全网搜索服务返回了异常状态。",
    );
  }

  return payload;
}
