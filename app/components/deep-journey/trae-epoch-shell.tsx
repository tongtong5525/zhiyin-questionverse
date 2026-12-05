"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { recordExploration } from "@/lib/exploration-client";
import type { LiveSearchResponse } from "@/lib/live-search-types";
import {
  buildTraeEpochPayload,
  type TraeEpochPayload,
} from "@/lib/trae-epoch-data";
import {
  buildChronoTimeline,
  type ChronoTimeline,
} from "@/lib/time-machine-timeline";
import {
  isQuestionId,
  normalizeQuestionText,
  questionStorageIdentity,
  questionStorageKey,
} from "@/lib/question-identity";
import { prepareEmbeddedTreaFrame } from "@/app/components/embedded-trea-frame";
import {
  readLiveJourneyCache,
  writeLiveJourneyCache,
} from "@/lib/browser-live-journey-cache";
import "./trae-epoch-shell.css";

type SearchState =
  | { status: "loading" }
  | { status: "live"; retrievedAt: string }
  | { status: "curated"; message?: string };

function normalizeQuestion(question?: string) {
  return normalizeQuestionText(question);
}

function arrivalIndex(
  timeline: ChronoTimeline,
  question: string,
  questionId?: string,
) {
  let arrivalId = "";
  try {
    const arrival = JSON.parse(
      window.localStorage.getItem(
        questionStorageKey("zhiyin-chronos-arrival", question, questionId),
      ) ?? "{}",
    ) as { sourceId?: string };
    arrivalId = arrival.sourceId ?? "";
  } catch {
    arrivalId = "";
  }
  const found = timeline.nodes.findIndex((node) => node.id === arrivalId);
  return found >= 0 ? found : Math.max(0, timeline.nodes.length - 1);
}

export function TraeEpochShell({
  question,
  questionId,
}: {
  question?: string;
  questionId?: string;
}) {
  const router = useRouter();
  const activeQuestion = normalizeQuestion(question);
  const activeQuestionId = isQuestionId(questionId) ? questionId : undefined;
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [timeline, setTimeline] = useState<ChronoTimeline | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [searchState, setSearchState] = useState<SearchState>(
    activeQuestion
      ? { status: "loading" }
      : {
          status: "curated",
          message: "当前阶段缺少可验证的问题身份。",
        },
  );
  const [frameReady, setFrameReady] = useState(false);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    if (!activeQuestion) {
      return;
    }

    const controller = new AbortController();
    const cached = readLiveJourneyCache(activeQuestion, activeQuestionId);
    if (cached) {
      const cachedTimeline = buildChronoTimeline(
        cached.items.items,
        cached.items.retrievedAt,
      );
      if (cachedTimeline) {
        const frame = window.requestAnimationFrame(() => {
          setTimeline(cachedTimeline);
          setSelectedIndex(
            arrivalIndex(cachedTimeline, activeQuestion, activeQuestionId),
          );
          setSearchState({
            status: "live",
            retrievedAt: cached.items.retrievedAt,
          });
        });
        recordExploration({
          id: questionStorageIdentity(activeQuestion, activeQuestionId),
          questionId: activeQuestionId,
          question: activeQuestion,
          eyebrow: "第 03 阶段 · 时代回声",
          href: `/question/postgrad-or-job/epoch-echo?q=${encodeURIComponent(
            activeQuestion,
          )}${
            activeQuestionId
              ? `&questionId=${encodeURIComponent(activeQuestionId)}`
              : ""
          }`,
        });
        return () => {
          controller.abort();
          window.cancelAnimationFrame(frame);
        };
      }
    }

    const url = new URL("/api/search", window.location.origin);
    url.searchParams.set("q", activeQuestion);

    fetch(url, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload = (await response.json()) as LiveSearchResponse;
        if (!payload.ok) {
          throw new Error(payload.error.message);
        }

        const nextTimeline = buildChronoTimeline(
          payload.items,
          payload.retrievedAt,
        );
        if (!nextTimeline) {
          throw new Error("检索结果中没有可用于时间节点的日期。");
        }

        setTimeline(nextTimeline);
        setSelectedIndex(
          arrivalIndex(nextTimeline, activeQuestion, activeQuestionId),
        );
        setSearchState({
          status: "live",
          retrievedAt: payload.retrievedAt,
        });
        writeLiveJourneyCache(activeQuestion, activeQuestionId, payload);
      })
      .catch((error: unknown) => {
        if ((error as { name?: string }).name === "AbortError") return;
        setTimeline(null);
        setSearchState({
          status: "curated",
          message:
            error instanceof Error
              ? error.message
              : "实时检索暂时不可用。",
        });
      });

    recordExploration({
      id: questionStorageIdentity(activeQuestion, activeQuestionId),
      questionId: activeQuestionId,
      question: activeQuestion,
      eyebrow: "第 03 阶段 · 时代回声",
      href: `${
        "/question/postgrad-or-job/epoch-echo"
      }?q=${encodeURIComponent(activeQuestion)}${
        activeQuestionId
          ? `&questionId=${encodeURIComponent(activeQuestionId)}`
          : ""
      }`,
    });

    return () => controller.abort();
  }, [
    activeQuestion,
    activeQuestionId,
    requestVersion,
  ]);

  const payload = useMemo(() => {
    if (!timeline) return null;
    return buildTraeEpochPayload({
      timeline,
      question: activeQuestion,
      questionId: activeQuestionId,
      selectedIndex,
      sourceLabel:
        searchState.status === "live"
          ? "实时检索来源"
          : timeline.source === "curated"
            ? "策展来源"
            : "示例来源",
    });
  }, [
    activeQuestion,
    activeQuestionId,
    searchState.status,
    selectedIndex,
    timeline,
  ]);

  const payloadName = useMemo(
    () => (payload ? JSON.stringify(payload) : ""),
    [payload],
  );

  const syncFrame = useCallback(
    (nextPayload: TraeEpochPayload) => {
      const frame = iframeRef.current;
      if (!frame) return;
      prepareEmbeddedTreaFrame(frame, [
        ".journey-global-nav",
        ".topbar > .brand",
      ]);
      const serialized = JSON.stringify(nextPayload);
      frame.name = serialized;
      try {
        frame.contentWindow?.postMessage(
          { type: "zhiyin:trae-data", payload: nextPayload },
          window.location.origin,
        );
      } catch {
        /* The next iframe navigation will reuse the window.name payload. */
      }
    },
    [],
  );

  useEffect(() => {
    if (payload) syncFrame(payload);
  }, [payload, syncFrame]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | { type?: string; index?: number; href?: string }
        | undefined;

      if (data?.type === "zhiyin:trae-ready") {
        setFrameReady(true);
        if (payload) syncFrame(payload);
        return;
      }

      if (
        data?.type === "zhiyin:trae-node" &&
        typeof data.index === "number" &&
        timeline
      ) {
        const index = Math.max(
          0,
          Math.min(timeline.nodes.length - 1, data.index),
        );
        const node = timeline.nodes[index];
        setSelectedIndex(index);
        if (node) {
          try {
            window.localStorage.setItem(
              questionStorageKey(
                "zhiyin-chronos-arrival",
                activeQuestion,
                activeQuestionId,
              ),
              JSON.stringify({
                date: node.dateLabel,
                sourceId: node.id,
                title: node.title,
                url: node.url,
              }),
            );
          } catch {
            // The selected source remains available in the current frame.
          }
        }
        return;
      }

      if (data?.type === "zhiyin:navigate" && data.href) {
        router.push(data.href);
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [
    activeQuestion,
    activeQuestionId,
    payload,
    router,
    syncFrame,
    timeline,
  ]);

  const iframeSrc = useMemo(() => {
    const search = new URLSearchParams({
      embed: "1",
      q: activeQuestion,
    });
    if (activeQuestionId) {
      search.set("questionId", activeQuestionId);
    }
    return `/trea/epoch-echo/scene-1-time-v2.html?${search.toString()}`;
  }, [activeQuestion, activeQuestionId]);

  if (!timeline || !payload || searchState.status === "loading") {
    const isLoading = searchState.status === "loading";
    return (
      <main className="trae-epoch-shell">
        <section className="trae-epoch-state" role="status">
          <span>{isLoading ? "TIME ECHO / 来源同步" : "TIME ECHO / 检索失败"}</span>
          <h1>
            {isLoading ? "正在重建时代回声" : "暂时无法建立当前问题的时间现场"}
          </h1>
          <p>
            {isLoading
              ? "正在检索真实来源、日期与原文链接。页面会在数据就绪后进入四场景。"
              : searchState.status === "curated"
                ? searchState.message
                : "没有取得可用的来源时间节点。"}
          </p>
          {!isLoading && (
            <div className="trae-epoch-state-actions">
              <button
                type="button"
                onClick={() => {
                  setSearchState({ status: "loading" });
                  setFrameReady(false);
                  setRequestVersion((value) => value + 1);
                }}
              >
                重新检索
              </button>
            </div>
          )}
          {isLoading && <i className="trae-epoch-loader" aria-hidden="true" />}
        </section>
      </main>
    );
  }

  return (
    <main className="trae-epoch-shell">
      <div
        className={`trae-epoch-stage ${frameReady ? "is-ready" : ""}`}
        aria-busy={!frameReady}
      >
        <iframe
          ref={iframeRef}
          name={payloadName}
          src={iframeSrc}
          title={`${activeQuestion} · 时代回声四场景`}
          onLoad={() => syncFrame(payload)}
        />
        {!frameReady && (
          <div className="trae-epoch-state is-overlay" role="status">
            <span>TIME ECHO / 场景装载</span>
            <h1>正在进入时代回声</h1>
            <p>同步当前问题、来源节点与四场景状态。</p>
            <i className="trae-epoch-loader" aria-hidden="true" />
          </div>
        )}
      </div>
    </main>
  );
}
