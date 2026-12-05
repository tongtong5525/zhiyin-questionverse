import "server-only";

import { randomUUID } from "node:crypto";
import { normalizeQuestionText } from "./question-identity";
import {
  encodeSseComment,
  encodeSseEvent,
  ServerSentEventParser,
  type ParsedSseEvent,
} from "./sse-events";
import { TtlInflightCache } from "./ttl-inflight-cache";
import {
  DEFAULT_ZHIDA_MODEL,
  ZHIDA_MODELS,
  type ZhidaErrorCode,
  type ZhidaErrorEvent,
  type ZhidaFailure,
  type ZhidaMetaEvent,
  type ZhidaModel,
} from "./zhida-types";

const DEFAULT_API_ROOT = "https://developer.zhihu.com";
const ANSWER_TTL_MS = 30 * 60 * 1000;
const QUOTA_TTL_MS = 15 * 1000;
const QUOTA_TIMEOUT_MS = 10_000;
const CONNECT_TIMEOUT_MS = 20_000;
const STREAM_IDLE_TIMEOUT_MS = 30_000;
const STREAM_TOTAL_TIMEOUT_MS = 120_000;
const MAX_QUERY_LENGTH = 100;
const textEncoder = new TextEncoder();

type RawQuotaResponse = {
  Code?: unknown;
  Message?: unknown;
  RequestId?: unknown;
  Data?: unknown;
  error?: {
    code?: unknown;
    message?: unknown;
  };
};

type QuotaRecord = {
  APIID: "zhida_openai";
  APIName: string;
  TotalQuota: number | null;
  TotalUsed: number | null;
  RemainingQuota: number | null;
};

type StoredAnswer = {
  requestId: string;
  content: string;
  reasoning: string;
  finishReason: string | null;
  generatedAt: string;
  completedAt: string;
  durationMs: number;
};

type ActiveGeneration = {
  requestId: string;
  startedAt: number;
};

type UpstreamStreamPayload = {
  id?: unknown;
  error?: {
    code?: unknown;
    type?: unknown;
    message?: unknown;
  };
  choices?: Array<{
    delta?: {
      content?: unknown;
      reasoning_content?: unknown;
    };
    finish_reason?: unknown;
  }>;
};

export type ZhidaServiceOptions = {
  fetchImpl?: typeof fetch;
  now?: () => number;
  createRequestId?: () => string;
  apiRoot?: string;
  answerTtlMs?: number;
  quotaTtlMs?: number;
  quotaTimeoutMs?: number;
  connectTimeoutMs?: number;
  streamIdleTimeoutMs?: number;
  streamTotalTimeoutMs?: number;
};

export type ZhidaGenerationInput = {
  query: string;
  model?: ZhidaModel;
  signal?: AbortSignal;
};

export type ZhidaStreamResult = {
  model: ZhidaModel;
  query: string;
  cached: boolean;
  body: ReadableStream<Uint8Array>;
};

export class ZhidaError extends Error {
  code: ZhidaErrorCode;
  requestId?: string;
  quotaRemaining?: number | null;

  constructor(
    code: ZhidaErrorCode,
    message: string,
    options: {
      requestId?: string;
      quotaRemaining?: number | null;
    } = {},
  ) {
    super(message);
    this.name = "ZhidaError";
    this.code = code;
    this.requestId = options.requestId;
    this.quotaRemaining = options.quotaRemaining;
  }
}

function integerOrNull(value: unknown) {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : Number.NaN;
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function requestIdFrom(payload: RawQuotaResponse | undefined) {
  return typeof payload?.RequestId === "string"
    ? payload.RequestId
    : undefined;
}

function isZhidaModel(value: unknown): value is ZhidaModel {
  return (
    typeof value === "string" &&
    (ZHIDA_MODELS as readonly string[]).includes(value)
  );
}

function timeoutValue(name: string, fallback: number) {
  const candidate = Number(process.env[name]);
  return Number.isFinite(candidate) && candidate > 0 ? candidate : fallback;
}

function isTimeoutReason(reason: unknown) {
  return (
    reason instanceof Error &&
    (reason.name === "TimeoutError" ||
      reason.name === "AbortError" ||
      /timeout/i.test(reason.message))
  );
}

function buildPrompt(query: string) {
  return [
    `请作为知识探索助理解读“${query}”。`,
    "回答需要依次覆盖：",
    "1. 定义与问题背景；",
    "2. 核心原理与工作机制；",
    "3. 关键概念及其关系；",
    "4. 相关方法、算法或技术路线；",
    "5. 真实应用场景与成立条件；",
    "6. 与相邻概念的区别；",
    "7. 值得继续核验和探索的问题。",
    "资料不足时请明确说明，不要编造来源、链接、统计数字、作者观点或知乎原文。",
    "不要声称回答中的事实全部来自知乎，也不要把本回答写成已核验的知乎原文。",
    "请使用清晰的 Markdown 小标题和段落，避免泛泛而谈。",
  ].join("\n");
}

function errorFromFailurePayload(payload: unknown, fallback: string) {
  const record =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : {};
  const error =
    record.error && typeof record.error === "object"
      ? (record.error as Record<string, unknown>)
      : {};
  const message =
    typeof error.message === "string" && error.message.trim()
      ? error.message
      : fallback;
  const code =
    typeof error.code === "string" && error.code.trim()
      ? error.code
      : null;
  const type =
    typeof error.type === "string" && error.type.trim()
      ? error.type
      : null;
  return { message, code, type };
}

function classifyHttpFailure(
  status: number,
  payload: unknown,
  quotaRemaining: number | null,
): ZhidaError {
  const upstream = errorFromFailurePayload(
    payload,
    "知乎直答服务没有返回可用的流式回答。",
  );

  if (status === 401 || status === 403) {
    return new ZhidaError(
      "AUTH_INVALID",
      "知乎直答鉴权失败，请更新服务端 Access Secret。",
      { quotaRemaining },
    );
  }

  if (status === 400 || upstream.type === "invalid_request_error") {
    return new ZhidaError(
      "UPSTREAM_INVALID_REQUEST",
      `知乎直答不接受当前请求：${upstream.message}`,
      { quotaRemaining },
    );
  }

  if (status === 429 || upstream.code?.includes("rate_limit")) {
    return new ZhidaError(
      quotaRemaining === 0 ? "QUOTA_EXCEEDED" : "RATE_LIMIT",
      quotaRemaining === 0
        ? "今日知乎直答额度已用完。"
        : "知乎直答请求过于频繁；额度仍有余量，请稍后主动再试。",
      { quotaRemaining },
    );
  }

  return new ZhidaError(
    "UPSTREAM_ERROR",
    `知乎直答服务暂时异常：${upstream.message}`,
    { quotaRemaining },
  );
}

function createDeadline(parent?: AbortSignal) {
  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const onParentAbort = () => controller.abort(parent?.reason);
  if (parent?.aborted) controller.abort(parent.reason);
  else parent?.addEventListener("abort", onParentAbort, { once: true });

  return {
    signal: controller.signal,
    abort: (reason?: unknown) => controller.abort(reason),
    setTimeout(ms: number) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort(new DOMException("Timeout", "TimeoutError"));
      }, ms);
    },
    clearTimeout() {
      if (timer) clearTimeout(timer);
      timer = undefined;
    },
    dispose() {
      if (timer) clearTimeout(timer);
      parent?.removeEventListener("abort", onParentAbort);
    },
    get timedOut() {
      return timedOut;
    },
  };
}

export function createZhidaService(options: ZhidaServiceOptions = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now;
  const createRequestId = options.createRequestId ?? randomUUID;
  const apiRoot = (
    options.apiRoot ??
    process.env.ZHIHU_API_BASE_URL?.trim() ??
    DEFAULT_API_ROOT
  ).replace(/\/+$/, "");
  const answerTtlMs =
    options.answerTtlMs ??
    timeoutValue("ZHIHU_ZHIDA_ANSWER_TTL_MS", ANSWER_TTL_MS);
  const quotaTtlMs =
    options.quotaTtlMs ??
    timeoutValue("ZHIHU_ZHIDA_QUOTA_TTL_MS", QUOTA_TTL_MS);
  const quotaTimeoutMs =
    options.quotaTimeoutMs ??
    timeoutValue("ZHIHU_ZHIDA_QUOTA_TIMEOUT_MS", QUOTA_TIMEOUT_MS);
  const connectTimeoutMs =
    options.connectTimeoutMs ??
    timeoutValue("ZHIHU_ZHIDA_CONNECT_TIMEOUT_MS", CONNECT_TIMEOUT_MS);
  const streamIdleTimeoutMs =
    options.streamIdleTimeoutMs ??
    timeoutValue(
      "ZHIHU_ZHIDA_STREAM_IDLE_TIMEOUT_MS",
      STREAM_IDLE_TIMEOUT_MS,
    );
  const streamTotalTimeoutMs =
    options.streamTotalTimeoutMs ??
    timeoutValue("ZHIHU_ZHIDA_STREAM_TOTAL_TIMEOUT_MS", STREAM_TOTAL_TIMEOUT_MS);

  const answerCache = new TtlInflightCache<StoredAnswer>(80, now);
  const quotaCache = new TtlInflightCache<QuotaRecord>(4, now);
  const active = new Map<string, ActiveGeneration>();

  function requiredCredential() {
    const credential = process.env.ZHIHU_ACCESS_SECRET?.trim();
    if (!credential) {
      throw new ZhidaError(
        "AUTH_REQUIRED",
        "当前服务端没有可用的知乎 Access Secret，AI 知识解读暂时不可用。",
      );
    }
    return credential;
  }

  async function requestQuota(): Promise<QuotaRecord> {
    const credential = requiredCredential();
    const deadline = createDeadline();
    deadline.setTimeout(quotaTimeoutMs);
    const url = new URL("/api/v1/quota", apiRoot);
    url.searchParams.set("APIIDs", "zhida_openai");

    try {
      const response = await fetchImpl(url, {
        method: "GET",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${credential}`,
          "X-Request-Timestamp": String(Math.floor(now() / 1000)),
        },
        signal: deadline.signal,
      });
      const text = await response.text();
      let payload: RawQuotaResponse | undefined;
      try {
        payload = text ? (JSON.parse(text) as RawQuotaResponse) : undefined;
      } catch {
        throw new ZhidaError(
          "QUOTA_CHECK_FAILED",
          "知乎免费额度接口返回了无法解析的数据；本次没有调用直答业务接口。",
        );
      }

      if (response.status === 401 || response.status === 403) {
        throw new ZhidaError(
          "AUTH_INVALID",
          "知乎凭证鉴权失败，无法完成直答额度预检。",
          { requestId: requestIdFrom(payload) },
        );
      }
      if (response.status === 429 || payload?.Code === 30001) {
        throw new ZhidaError(
          "RATE_LIMIT",
          "知乎免费额度接口暂时受限；本次没有调用直答业务接口。",
          { requestId: requestIdFrom(payload) },
        );
      }
      if (!response.ok || (payload?.Code !== undefined && payload.Code !== 0)) {
        throw new ZhidaError(
          "QUOTA_CHECK_FAILED",
          "无法确认知乎直答剩余额度；本次没有调用直答业务接口。",
          { requestId: requestIdFrom(payload) },
        );
      }

      const records = Array.isArray(payload?.Data) ? payload.Data : [];
      const record = records.find(
        (item) =>
          item &&
          typeof item === "object" &&
          (item as { APIID?: unknown }).APIID === "zhida_openai",
      ) as Record<string, unknown> | undefined;
      if (!record) {
        throw new ZhidaError(
          "QUOTA_CHECK_FAILED",
          "知乎额度接口没有返回 zhida_openai 项。",
        );
      }

      const remaining = integerOrNull(record.RemainingQuota);
      if (remaining === null || remaining < 0) {
        throw new ZhidaError(
          "QUOTA_CHECK_FAILED",
          "知乎直答剩余额度暂时无法确认；本次没有调用直答业务接口。",
        );
      }

      return {
        APIID: "zhida_openai",
        APIName:
          typeof record.APIName === "string" && record.APIName.trim()
            ? record.APIName
            : "直答",
        TotalQuota: integerOrNull(record.TotalQuota),
        TotalUsed: integerOrNull(record.TotalUsed),
        RemainingQuota: remaining,
      };
    } catch (error) {
      if (error instanceof ZhidaError) throw error;
      if (deadline.timedOut || isTimeoutReason(error)) {
        throw new ZhidaError(
          "QUOTA_CHECK_FAILED",
          "知乎免费额度预检超时；本次没有调用直答业务接口，也不会自动重试。",
        );
      }
      throw new ZhidaError(
        "NETWORK_ERROR",
        "无法连接知乎免费额度接口；本次没有调用直答业务接口。",
      );
    } finally {
      deadline.dispose();
    }
  }

  async function getQuota() {
    const result = await quotaCache.getOrLoad(
      "zhida_openai",
      quotaTtlMs,
      requestQuota,
    );
    return result.value;
  }

  function releaseActive(cacheKey: string, requestId: string) {
    if (active.get(cacheKey)?.requestId === requestId) {
      active.delete(cacheKey);
    }
  }

  function replayCached(
    cached: StoredAnswer,
    query: string,
    model: ZhidaModel,
  ): ReadableStream<Uint8Array> {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const meta: ZhidaMetaEvent = {
          requestId: cached.requestId,
          model,
          query,
          status: "cache_hit",
          cached: true,
          generatedAt: cached.generatedAt,
        };
        controller.enqueue(textEncoder.encode(encodeSseEvent("meta", meta)));

        if (cached.reasoning) {
          controller.enqueue(
            textEncoder.encode(
              encodeSseEvent("reasoning", { text: cached.reasoning }),
            ),
          );
        }

        for (let index = 0; index < cached.content.length; index += 120) {
          controller.enqueue(
            textEncoder.encode(
              encodeSseEvent("delta", {
                text: cached.content.slice(index, index + 120),
              }),
            ),
          );
        }

        controller.enqueue(
          textEncoder.encode(
            encodeSseEvent("done", {
              requestId: cached.requestId,
              cached: true,
              finishReason: cached.finishReason,
              durationMs: cached.durationMs,
              completedAt: cached.completedAt,
            }),
          ),
        );
        controller.close();
      },
    });

    return body;
  }

  async function openUpstream(input: {
    cacheKey: string;
    query: string;
    model: ZhidaModel;
    requestId: string;
    signal?: AbortSignal;
  }): Promise<ReadableStream<Uint8Array>> {
    const { cacheKey, query, model, requestId, signal } = input;
    const quota = await getQuota();

    if (quota.RemainingQuota === 0) {
      throw new ZhidaError(
        "QUOTA_EXCEEDED",
        "今日知乎直答额度已用完；本次没有发送上游直答业务请求。",
        { quotaRemaining: 0 },
      );
    }

    const credential = requiredCredential();
    // The next response may consume one unit immediately. Invalidate the
    // short-lived quota value so the next request observes the real balance.
    quotaCache.delete("zhida_openai");

    const deadline = createDeadline(signal);
    let clientCancelled = false;
    const onClientAbort = () => {
      clientCancelled = true;
      deadline.abort(new DOMException("Client cancelled", "AbortError"));
    };
    signal?.addEventListener("abort", onClientAbort, { once: true });
    deadline.setTimeout(connectTimeoutMs);

    let response: Response;
    try {
      response = await fetchImpl(
        new URL("/v1/chat/completions", apiRoot),
        {
          method: "POST",
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${credential}`,
            "X-Request-Timestamp": String(Math.floor(now() / 1000)),
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
          body: JSON.stringify({
            model,
            messages: [{ role: "user", content: buildPrompt(query) }],
            stream: true,
          }),
          signal: deadline.signal,
        },
      );
    } catch (error) {
      deadline.dispose();
      signal?.removeEventListener("abort", onClientAbort);
      if (clientCancelled) {
        throw new ZhidaError(
          "CANCELLED",
          "用户已取消本次 AI 解读。",
          { requestId },
        );
      }
      if (deadline.timedOut || isTimeoutReason(error)) {
        throw new ZhidaError(
          "TIMEOUT",
          "连接知乎直答超时；本次没有自动重试。",
          { requestId, quotaRemaining: quota.RemainingQuota },
        );
      }
      throw new ZhidaError(
        "NETWORK_ERROR",
        "无法连接知乎直答服务，请检查网络后主动重试。",
        { requestId, quotaRemaining: quota.RemainingQuota },
      );
    }

    deadline.clearTimeout();
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !contentType.toLowerCase().includes("text/event-stream")) {
      const text = await response.text();
      let payload: unknown;
      try {
        payload = text ? JSON.parse(text) : undefined;
      } catch {
        payload = undefined;
      }
      let remaining = quota.RemainingQuota;
      if (response.status === 429) {
        quotaCache.delete("zhida_openai");
        try {
          remaining = (await getQuota()).RemainingQuota;
        } catch {
          remaining = null;
        }
      }
      deadline.dispose();
      signal?.removeEventListener("abort", onClientAbort);
      throw classifyHttpFailure(response.status, payload, remaining);
    }

    if (!response.body) {
      deadline.dispose();
      signal?.removeEventListener("abort", onClientAbort);
      throw new ZhidaError(
        "UPSTREAM_ERROR",
        "知乎直答没有返回可读取的响应体。",
        { requestId, quotaRemaining: quota.RemainingQuota },
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const parser = new ServerSentEventParser();
    const startedAt = now();
    let content = "";
    let reasoning = "";
    let finishReason: string | null = null;
    let upstreamId: string | undefined;
    let sawDone = false;
    let finished = false;

    const totalTimer = setTimeout(() => {
      deadline.abort(new DOMException("Total timeout", "TimeoutError"));
    }, streamTotalTimeoutMs);

    const cleanup = () => {
      clearTimeout(totalTimer);
      deadline.clearTimeout();
      deadline.dispose();
      signal?.removeEventListener("abort", onClientAbort);
      releaseActive(cacheKey, requestId);
    };

    const closeWithError = (
      error: ZhidaError,
      controller: ReadableStreamDefaultController<Uint8Array>,
      partial: boolean,
    ) => {
      if (finished) return;
      finished = true;
      try {
        const payload: ZhidaErrorEvent = {
          code: error.code,
          message: error.message,
          requestId,
          quotaRemaining: error.quotaRemaining,
          retryable: false,
          partial,
        };
        controller.enqueue(textEncoder.encode(encodeSseEvent("error", payload)));
        controller.close();
      } catch {
        // The client has already disconnected.
      }
      cleanup();
    };

    const complete = (controller: ReadableStreamDefaultController<Uint8Array>) => {
      if (finished) return;
      if (!content.trim()) {
        closeWithError(
          new ZhidaError(
            "EMPTY_RESPONSE",
            reasoning
              ? "知乎直答只返回了思考过程，没有返回可展示的最终回答。"
              : "知乎直答返回完成信号，但没有可展示的回答内容。",
            { requestId, quotaRemaining: quota.RemainingQuota },
          ),
          controller,
          reasoning.length > 0,
        );
        return;
      }

      finished = true;
      const completedAt = new Date(now()).toISOString();
      const stored: StoredAnswer = {
        requestId,
        content,
        reasoning,
        finishReason,
        generatedAt: new Date(startedAt).toISOString(),
        completedAt,
        durationMs: Math.max(0, now() - startedAt),
      };
      answerCache.set(cacheKey, stored, answerTtlMs);
      try {
        controller.enqueue(
          textEncoder.encode(
            encodeSseEvent("done", {
              requestId,
              cached: false,
              finishReason,
              durationMs: stored.durationMs,
              completedAt,
            }),
          ),
        );
        controller.close();
      } catch {
        // Caching still helps a later deliberate retry even if this client left.
      }
      cleanup();
    };

    const handleEvent = (
      event: ParsedSseEvent,
      controller: ReadableStreamDefaultController<Uint8Array>,
    ) => {
      if (event.data.trim() === "[DONE]") {
        sawDone = true;
        complete(controller);
        return;
      }

      let payload: UpstreamStreamPayload;
      try {
        payload = JSON.parse(event.data) as UpstreamStreamPayload;
      } catch {
        throw new ZhidaError(
          "STREAM_ERROR",
          "知乎直答流中包含无法解析的事件。",
          { requestId, quotaRemaining: quota.RemainingQuota },
        );
      }

      if (typeof payload.id === "string" && !upstreamId) {
        upstreamId = payload.id;
      }

      if (payload.error) {
        const upstreamMessage =
          typeof payload.error.message === "string" &&
          payload.error.message.trim()
            ? payload.error.message
            : "知乎直答流中断。";
        throw new ZhidaError(
          "STREAM_ERROR",
          `知乎直答在生成过程中报错：${upstreamMessage}`,
          { requestId, quotaRemaining: quota.RemainingQuota },
        );
      }

      const choice = Array.isArray(payload.choices)
        ? payload.choices[0]
        : undefined;
      const reasoningDelta = choice?.delta?.reasoning_content;
      if (typeof reasoningDelta === "string" && reasoningDelta) {
        reasoning += reasoningDelta;
        controller.enqueue(
          textEncoder.encode(
            encodeSseEvent("reasoning", { text: reasoningDelta }),
          ),
        );
      }

      const contentDelta = choice?.delta?.content;
      if (typeof contentDelta === "string" && contentDelta) {
        content += contentDelta;
        controller.enqueue(
          textEncoder.encode(
            encodeSseEvent("delta", { text: contentDelta }),
          ),
        );
      }

      if (
        typeof choice?.finish_reason === "string" &&
        choice.finish_reason
      ) {
        if (choice.finish_reason === "error") {
          throw new ZhidaError(
            "STREAM_ERROR",
            "知乎直答以 error 状态结束本次生成。",
            { requestId, quotaRemaining: quota.RemainingQuota },
          );
        }
        finishReason = choice.finish_reason;
      }
    };

    return new ReadableStream<Uint8Array>({
      start(controller) {
        const meta: ZhidaMetaEvent = {
          requestId,
          model,
          query,
          status: "generating",
          cached: false,
          quotaRemaining: quota.RemainingQuota,
        };
        controller.enqueue(textEncoder.encode(encodeSseEvent("meta", meta)));

        deadline.setTimeout(streamIdleTimeoutMs);
        void (async () => {
          try {
            while (!finished) {
              const result = await reader.read();
              if (result.done) {
                const tail = decoder.decode();
                const batch = tail
                  ? parser.push(tail)
                  : { events: [], comments: [] };
                const finalBatch = parser.finish();
                for (const comment of [...batch.comments, ...finalBatch.comments]) {
                  controller.enqueue(
                    textEncoder.encode(encodeSseComment(comment)),
                  );
                }
                for (const event of [...batch.events, ...finalBatch.events]) {
                  handleEvent(event, controller);
                  if (finished) return;
                }

                if (finishReason && content.trim()) {
                  complete(controller);
                } else {
                  closeWithError(
                    new ZhidaError(
                      "STREAM_INCOMPLETE",
                      sawDone
                        ? "知乎直答流在完成标记后异常结束。"
                        : "知乎直答流在未收到 [DONE] 或 finish_reason 前结束，回答不完整。",
                      { requestId, quotaRemaining: quota.RemainingQuota },
                    ),
                    controller,
                    content.length > 0 || reasoning.length > 0,
                  );
                }
                return;
              }

              deadline.setTimeout(streamIdleTimeoutMs);
              const chunk = decoder.decode(result.value, { stream: true });
              const batch = parser.push(chunk);
              for (const comment of batch.comments) {
                controller.enqueue(
                  textEncoder.encode(encodeSseComment(comment)),
                );
              }
              for (const event of batch.events) {
                handleEvent(event, controller);
                if (finished) return;
              }
            }
          } catch (error) {
            if (finished) return;
            if (clientCancelled || signal?.aborted) {
              closeWithError(
                new ZhidaError(
                  "CANCELLED",
                  "用户已取消本次 AI 解读。",
                  { requestId },
                ),
                controller,
                content.length > 0 || reasoning.length > 0,
              );
              return;
            }
            if (deadline.timedOut || isTimeoutReason(error)) {
              closeWithError(
                new ZhidaError(
                  "TIMEOUT",
                  "知乎直答流超时中断；本次没有自动重试。",
                  { requestId, quotaRemaining: quota.RemainingQuota },
                ),
                controller,
                content.length > 0 || reasoning.length > 0,
              );
              return;
            }
            if (error instanceof ZhidaError) {
              closeWithError(
                error,
                controller,
                content.length > 0 || reasoning.length > 0,
              );
              return;
            }
            closeWithError(
              new ZhidaError(
                "STREAM_ERROR",
                "知乎直答流读取失败，本次回答未完成。",
                { requestId, quotaRemaining: quota.RemainingQuota },
              ),
              controller,
              content.length > 0 || reasoning.length > 0,
            );
          }
        })();
      },
      cancel() {
        clientCancelled = true;
        deadline.abort(new DOMException("Client cancelled", "AbortError"));
        void reader.cancel().catch(() => undefined);
        cleanup();
      },
    });
  }

  async function stream(input: ZhidaGenerationInput): Promise<ZhidaStreamResult> {
    const query = normalizeQuestionText(input.query);
    const model = input.model ?? DEFAULT_ZHIDA_MODEL;
    if (query.length < 2 || query.length > MAX_QUERY_LENGTH) {
      throw new ZhidaError(
        "INVALID_PARAMETERS",
        `问题必须为 2–${MAX_QUERY_LENGTH} 个字。`,
      );
    }
    if (!isZhidaModel(model)) {
      throw new ZhidaError(
        "INVALID_PARAMETERS",
        "model 必须是 zhida-fast-1p5、zhida-thinking-1p5 或 zhida-agent。",
      );
    }
    if (input.signal?.aborted) {
      throw new ZhidaError("CANCELLED", "用户已取消本次 AI 解读。");
    }

    const cacheKey = `${query.toLocaleLowerCase("zh-CN")}|${model}`;
    const cached = answerCache.get(cacheKey);
    if (cached) {
      return {
        model,
        query,
        cached: true,
        body: replayCached(cached, query, model),
      };
    }

    if (active.has(cacheKey)) {
      throw new ZhidaError(
        "GENERATION_IN_PROGRESS",
        "相同问题与模式的 AI 解读正在生成，请等待当前请求或先取消。",
        { requestId: active.get(cacheKey)?.requestId },
      );
    }

    const requestId = createRequestId();
    active.set(cacheKey, { requestId, startedAt: now() });

    try {
      const body = await openUpstream({
        cacheKey,
        query,
        model,
        requestId,
        signal: input.signal,
      });
      return { model, query, cached: false, body };
    } catch (error) {
      releaseActive(cacheKey, requestId);
      if (error instanceof ZhidaError) throw error;
      throw new ZhidaError(
        "UPSTREAM_ERROR",
        "AI 知识解读启动失败，请稍后主动重试。",
        { requestId },
      );
    }
  }

  return {
    stream,
    clearCache() {
      answerCache.clear();
      quotaCache.clear();
      active.clear();
    },
  };
}

export const zhidaService = createZhidaService();

export function zhidaFailure(error: unknown, requestId?: string): ZhidaFailure {
  const normalized =
    error instanceof ZhidaError
      ? error
      : new ZhidaError(
          "UPSTREAM_ERROR",
          "AI 知识解读发生未知错误，请稍后主动重试。",
          { requestId },
        );
  return {
    ok: false,
    error: {
      code: normalized.code,
      message: normalized.message,
      requestId: normalized.requestId ?? requestId,
      quotaRemaining: normalized.quotaRemaining,
      retryable: false,
    },
  };
}
