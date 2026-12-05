"use client";

import { useEffect, useRef, useState } from "react";
import { ServerSentEventParser } from "@/lib/sse-events";
import {
  DEFAULT_ZHIDA_MODEL,
  ZHIDA_MODEL_OPTIONS,
  type ZhidaDoneEvent,
  type ZhidaErrorCode,
  type ZhidaErrorEvent,
  type ZhidaFailure,
  type ZhidaMetaEvent,
  type ZhidaModel,
  type ZhidaTextEvent,
} from "@/lib/zhida-types";

export type ZhidaGenerationStatus =
  | "idle"
  | "connecting"
  | "generating"
  | "complete"
  | "error"
  | "cancelled";

export type ZhidaPanelSnapshot = {
  status: ZhidaGenerationStatus;
  hasAnswer: boolean;
  hasFirstContent: boolean;
  cached: boolean;
};

type ActiveGeneration = {
  key: string;
  controller: AbortController;
};

const errorCopy: Record<
  ZhidaErrorCode,
  { title: string; hint: string }
> = {
  INVALID_PARAMETERS: {
    title: "AI 解读参数无效",
    hint: "请保留当前问题，并选择页面提供的三个模式之一。",
  },
  AUTH_REQUIRED: {
    title: "AI 解读服务尚未就绪",
    hint: "请稍后重试。",
  },
  AUTH_INVALID: {
    title: "AI 解读服务连接失败",
    hint: "请稍后重试。",
  },
  QUOTA_EXCEEDED: {
    title: "今日知乎直答额度已用完",
    hint: "请稍后再试。",
  },
  QUOTA_CHECK_FAILED: {
    title: "暂时无法确认直答额度",
    hint: "请稍后再试。",
  },
  RATE_LIMIT: {
    title: "知乎直答请求受限",
    hint: "这不代表回答为空。本页不会自动重试，请稍后主动再试。",
  },
  NETWORK_ERROR: {
    title: "暂时连接不上知乎直答",
    hint: "请检查网络后重试。",
  },
  TIMEOUT: {
    title: "本次直答流超时",
    hint: "已收到的片段会保留但不完整；不会自动重试。",
  },
  UPSTREAM_ERROR: {
    title: "知乎直答服务暂时异常",
    hint: "请保留请求编号，并稍后主动重试。",
  },
  UPSTREAM_INVALID_REQUEST: {
    title: "知乎直答不接受当前请求",
    hint: "请稍后重试，或切换其他解读模式。",
  },
  STREAM_ERROR: {
    title: "直答在生成过程中中断",
    hint: "已收到的内容不是完整回答；本次没有自动重试。",
  },
  STREAM_INCOMPLETE: {
    title: "直答流没有正常完成",
    hint: "未收到完整结束标记，已收到的内容可能不完整。",
  },
  EMPTY_RESPONSE: {
    title: "知乎直答没有返回最终回答",
    hint: "请稍后重试。",
  },
  GENERATION_IN_PROGRESS: {
    title: "相同问题的直答正在生成",
    hint: "为防重复消耗额度，请等待当前请求或先取消。",
  },
  CANCELLED: {
    title: "本次 AI 解读已取消",
    hint: "已收到的内容会保留。",
  },
};

function formatDuration(durationMs?: number) {
  if (
    durationMs === undefined ||
    !Number.isFinite(durationMs) ||
    durationMs < 0
  ) {
    return null;
  }
  if (durationMs < 1000) return `${Math.round(durationMs)} 毫秒`;
  return `${(durationMs / 1000).toFixed(1)} 秒`;
}

export function LiveZhidaInterpretation({
  query,
  questionId,
  filterActive = false,
  onPanelStateChange,
}: {
  query: string;
  questionId?: string;
  filterActive?: boolean;
  onPanelStateChange?: (snapshot: ZhidaPanelSnapshot) => void;
}) {
  const [model, setModel] = useState<ZhidaModel>(DEFAULT_ZHIDA_MODEL);
  const [status, setStatus] = useState<ZhidaGenerationStatus>("idle");
  const [answer, setAnswer] = useState("");
  const [reasoning, setReasoning] = useState("");
  const [meta, setMeta] = useState<ZhidaMetaEvent | null>(null);
  const [done, setDone] = useState<ZhidaDoneEvent | null>(null);
  const [error, setError] = useState<
    (ZhidaFailure["error"] & { partial: boolean }) | null
  >(null);
  const [hasFirstContent, setHasFirstContent] = useState(false);
  const activeRef = useRef<ActiveGeneration | null>(null);
  const firstContentRef = useRef(false);
  const answerRef = useRef("");
  const reasoningRef = useRef("");
  const identity = `${query}\u0000${questionId ?? ""}`;

  const isRequesting = status === "connecting" || status === "generating";
  const activeModel = ZHIDA_MODEL_OPTIONS.find(
    (option) => option.model === model,
  );
  const duration = formatDuration(done?.durationMs);
  const cached = Boolean(done?.cached || meta?.cached);
  const previousPanelSignatureRef = useRef("");

  useEffect(() => {
    const snapshot: ZhidaPanelSnapshot = {
      status,
      hasAnswer: answer.length > 0,
      hasFirstContent,
      cached,
    };
    const signature = JSON.stringify(snapshot);
    if (signature === previousPanelSignatureRef.current) return;
    previousPanelSignatureRef.current = signature;
    onPanelStateChange?.(snapshot);
  }, [
    answer.length,
    cached,
    hasFirstContent,
    onPanelStateChange,
    status,
  ]);

  function abortActive() {
    const current = activeRef.current;
    activeRef.current = null;
    current?.controller.abort();
  }

  function resetPanel() {
    abortActive();
    setStatus("idle");
    setAnswer("");
    setReasoning("");
    setMeta(null);
    setDone(null);
    setError(null);
    setHasFirstContent(false);
    firstContentRef.current = false;
    answerRef.current = "";
    reasoningRef.current = "";
  }

  useEffect(() => {
    return () => {
      const current = activeRef.current;
      activeRef.current = null;
      current?.controller.abort();
    };
  }, []);

  function isCurrent(generationKey: string, signal: AbortSignal) {
    return (
      !signal.aborted &&
      activeRef.current?.key === generationKey &&
      !activeRef.current.controller.signal.aborted
    );
  }

  function applyError(
    generationKey: string,
    signal: AbortSignal,
    value: ZhidaFailure["error"] & { partial?: boolean },
  ) {
    if (!isCurrent(generationKey, signal)) return;
    activeRef.current = null;
    setError({
      ...value,
      partial:
        value.partial ??
        (answerRef.current.length > 0 ||
          reasoningRef.current.length > 0),
    });
    setStatus("error");
  }

  function handleEvent(
    eventName: string,
    payload: unknown,
    generationKey: string,
    signal: AbortSignal,
  ) {
    if (!isCurrent(generationKey, signal)) return;

    if (eventName === "meta") {
      const nextMeta = payload as ZhidaMetaEvent;
      setMeta(nextMeta);
      setStatus(nextMeta.cached ? "generating" : "connecting");
      return;
    }

    if (eventName === "reasoning") {
      const next = payload as ZhidaTextEvent;
      if (typeof next?.text === "string" && next.text) {
        setStatus("generating");
        reasoningRef.current += next.text;
        setReasoning((current) => current + next.text);
      }
      return;
    }

    if (eventName === "delta") {
      const next = payload as ZhidaTextEvent;
      if (typeof next?.text === "string" && next.text) {
        if (!firstContentRef.current) {
          firstContentRef.current = true;
          setHasFirstContent(true);
        }
        setStatus("generating");
        answerRef.current += next.text;
        setAnswer((current) => current + next.text);
      }
      return;
    }

    if (eventName === "done") {
      const next = payload as ZhidaDoneEvent;
      activeRef.current = null;
      setDone(next);
      setStatus("complete");
      setError(null);
      return;
    }

    if (eventName === "error") {
      const next = payload as ZhidaErrorEvent;
      applyError(generationKey, signal, {
        code: next.code,
        message: next.message,
        requestId: next.requestId,
        quotaRemaining: next.quotaRemaining,
        retryable: false,
        partial: next.partial,
      });
    }
  }

  async function startGeneration() {
    if (isRequesting || activeRef.current) return;

    const generationKey = `${identity}\u0000${model}`;
    resetPanel();
    const controller = new AbortController();
    activeRef.current = { key: generationKey, controller };
    setStatus("connecting");

    try {
      const response = await fetch("/api/zhihu/zhida", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, model, questionId }),
        signal: controller.signal,
      });

      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("text/event-stream")) {
        const payload = (await response.json()) as ZhidaFailure;
        if (payload?.ok === false) {
          applyError(generationKey, controller.signal, payload.error);
        } else {
          applyError(generationKey, controller.signal, {
            code: "UPSTREAM_ERROR",
            message: "AI 解读接口返回了无法识别的响应。",
            retryable: false,
          });
        }
        return;
      }

      if (!response.body) {
        applyError(generationKey, controller.signal, {
          code: "UPSTREAM_ERROR",
          message: "AI 解读接口没有返回可读取的流。",
          retryable: false,
        });
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const parser = new ServerSentEventParser();
      let sawDone = false;

      while (true) {
        const result = await reader.read();
        if (!isCurrent(generationKey, controller.signal)) {
          void reader.cancel().catch(() => undefined);
          return;
        }

        if (result.done) {
          const tail = decoder.decode();
          if (tail) {
            const batch = parser.push(tail);
            for (const event of batch.events) {
              if (event.event === "done") sawDone = true;
              handleEvent(
                event.event,
                JSON.parse(event.data) as unknown,
                generationKey,
                controller.signal,
              );
            }
          }
          const finalBatch = parser.finish();
          for (const event of finalBatch.events) {
            if (event.event === "done") sawDone = true;
            handleEvent(
              event.event,
              JSON.parse(event.data) as unknown,
              generationKey,
              controller.signal,
            );
          }

          if (!sawDone && isCurrent(generationKey, controller.signal)) {
            applyError(generationKey, controller.signal, {
              code: "STREAM_INCOMPLETE",
              message: "直答流在完成标记前结束，已收到内容不完整。",
              retryable: false,
              partial: true,
            });
          }
          return;
        }

        const batch = parser.push(
          decoder.decode(result.value, { stream: true }),
        );
        for (const event of batch.events) {
          if (event.event === "done") sawDone = true;
          handleEvent(
            event.event,
            JSON.parse(event.data) as unknown,
            generationKey,
            controller.signal,
          );
        }
      }
    } catch (caught) {
      if (!isCurrent(generationKey, controller.signal)) return;
      const aborted =
        controller.signal.aborted ||
        (caught as { name?: string }).name === "AbortError";
      applyError(generationKey, controller.signal, {
        code: aborted ? "CANCELLED" : "NETWORK_ERROR",
        message: aborted
          ? "用户已取消本次 AI 解读。"
          : "页面无法连接本站 AI 解读接口。",
        retryable: false,
      });
    }
  }

  function cancelGeneration() {
    if (!activeRef.current) return;
    const current = activeRef.current;
    activeRef.current = null;
    current.controller.abort();
    setStatus("cancelled");
  }

  function changeModel(nextModel: ZhidaModel) {
    if (isRequesting || activeRef.current || nextModel === model) return;
    resetPanel();
    setModel(nextModel);
  }

  return (
    <section
      id="live-zhida-interpretation"
      className={`live-zhida-panel is-${status}`}
      data-zhida-status={status}
      data-ai-filter-active={filterActive ? "true" : "false"}
      aria-labelledby="live-zhida-title"
      tabIndex={-1}
    >
      <div className="live-zhida-heading">
        <div>
          <div className="live-zhida-badges">
            <span className="section-kicker">ZHIHU ZHIDA · AI KNOWLEDGE</span>
            <b>知乎直答生成内容</b>
            {filterActive && <b>内容类型筛选 · 独立区域</b>}
          </div>
          <h2 id="live-zhida-title">AI 知识解读</h2>
        </div>
        <div className="live-zhida-mode" role="group" aria-label="直答模式">
          {ZHIDA_MODEL_OPTIONS.map((option) => (
            <button
              key={option.model}
              type="button"
              className={model === option.model ? "is-active" : ""}
              aria-pressed={model === option.model}
              disabled={isRequesting}
              title={option.description}
              onClick={() => changeModel(option.model)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <p className="live-zhida-disclaimer">
        AI 生成内容，尚未提供结构化可核验引用；请结合上方真实知乎原文核验。
      </p>

      <div className="live-zhida-controls">
        <div>
          <strong>
            {status === "idle"
              ? filterActive
                ? "AI 知识解读尚未生成"
                : "需要一份关于这个知识的结构化解读吗？"
              : status === "connecting"
                ? "正在完成额度预检并连接直答…"
                : status === "generating"
                  ? hasFirstContent
                    ? "回答正在逐步生成"
                    : "已连接上游，等待首字…"
                  : status === "complete"
                    ? cached
                      ? "已载入缓存回答"
                      : "本次知识解读已完成"
                    : status === "cancelled"
                      ? "本次 AI 解读已取消"
                      : errorCopy[error?.code ?? "UPSTREAM_ERROR"].title}
          </strong>
          <small>{activeModel?.description}</small>
        </div>

        {!isRequesting && (
          <button
            className="live-zhida-start"
            type="button"
            disabled={false}
            onClick={() => void startGeneration()}
          >
            {status === "idle"
              ? "AI 帮我理解这个知识"
              : status === "complete"
                ? cached
                  ? "读取缓存并重新展示"
                  : "重新展示这份解读"
                : "再次尝试 AI 解读"}
          </button>
        )}
        {isRequesting && (
          <button
            className="live-zhida-cancel"
            type="button"
            onClick={cancelGeneration}
          >
            取消本次生成
          </button>
        )}
      </div>

      <div className="live-zhida-status-line" role="status" aria-live="polite">
        <span>
          {status === "idle" && "点击按钮后才会生成，检索过程不会自动调用。"}
          {status === "connecting" && "正在检查可用额度…"}
          {status === "generating" &&
            `生成中 · 已收到 ${answer.length} 字${
              hasFirstContent ? " · 首字已显示" : ""
            }`}
          {status === "complete" &&
            `${cached ? "缓存重放" : "生成完成"}${duration ? ` · ${duration}` : ""}`}
          {status === "cancelled" &&
            `已取消 · 保留 ${answer.length} 字未完成片段`}
          {status === "error" && `生成失败 · ${error?.code ?? "UPSTREAM_ERROR"}`}
        </span>
        {cached && status === "complete" && (
          <strong>缓存结果 · 未再次请求上游</strong>
        )}
      </div>

      {reasoning && (
        <details className="live-zhida-reasoning">
          <summary>查看模型思考过程（不替代最终回答）</summary>
          <p>{reasoning}</p>
        </details>
      )}

      {answer && (
        <div className="live-zhida-answer">
          <div className="live-zhida-answer-label">
            <span>知乎直答生成内容</span>
            <small>独立 AI 区域 · 非知乎原文</small>
          </div>
          <div
            className="live-zhida-answer-body"
            tabIndex={0}
            aria-label="AI 知识解读完整回答，可滚动查看全文"
          >
            {answer}
          </div>
        </div>
      )}

      {status === "error" && error && (
        <div className="live-zhida-error" role="alert">
          <span>{error.code}</span>
          <div>
            <strong>{errorCopy[error.code].title}</strong>
            <p>{error.message}</p>
            <small>
              {error.partial
                ? "上方已收到的片段不完整，系统没有把它当作完整回答。"
                : errorCopy[error.code].hint}
            </small>
            {error.quotaRemaining !== undefined && (
              <small>
                {error.quotaRemaining === null
                  ? "直答剩余额度暂时无法确认。"
                  : `直答剩余额度：${error.quotaRemaining} 次。`}
              </small>
            )}
            {error.requestId && (
              <small>Request ID · {error.requestId}</small>
            )}
          </div>
        </div>
      )}

      {status === "cancelled" && (
        <div className="live-zhida-cancelled" role="status">
          <strong>本次生成已取消</strong>
          <span>
            {answer
              ? "已收到片段保留用于阅读，但没有完成标记，也不会进入回答缓存。"
              : "上游连接已中止，没有保存本次回答。"}
          </span>
        </div>
      )}
    </section>
  );
}
