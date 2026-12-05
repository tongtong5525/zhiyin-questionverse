"use client";

import { useCallback, useEffect, useState } from "react";
import {
  buildLiveJourneyModel,
  type LiveJourneyModel,
} from "@/lib/live-journey-model";
import type { LiveSearchResponse } from "@/lib/live-search-types";
import { buildChronoTimeline } from "@/lib/time-machine-timeline";
import {
  normalizeQuestionText,
  questionStorageIdentity,
} from "@/lib/question-identity";
import {
  clearLiveJourneyCache,
  readLiveJourneyCache,
  writeLiveJourneyCache,
} from "@/lib/browser-live-journey-cache";

type JourneyState =
  | { status: "loading" }
  | { status: "ready"; model: LiveJourneyModel; cached: boolean }
  | { status: "error"; message: string };

function normalizeQuestion(question?: string) {
  return normalizeQuestionText(question);
}

export function useLiveJourney(question?: string, questionId?: string) {
  const activeQuestion = normalizeQuestion(question);
  const cacheIdentity = questionStorageIdentity(activeQuestion, questionId);
  const [state, setState] = useState<JourneyState>(
    activeQuestion
      ? { status: "loading" }
      : { status: "error", message: "当前阶段缺少可验证的问题身份。" },
  );
  const [requestVersion, setRequestVersion] = useState(0);

  const refresh = useCallback(() => {
    clearLiveJourneyCache(activeQuestion, questionId);
    setState({ status: "loading" });
    setRequestVersion((value) => value + 1);
  }, [activeQuestion, questionId]);

  useEffect(() => {
    if (!activeQuestion) {
      return;
    }

    const controller = new AbortController();

    const cached = readLiveJourneyCache(activeQuestion, questionId);
    if (cached) {
      const timeline = buildChronoTimeline(
        cached.items.items,
        cached.items.retrievedAt,
      );
      if (timeline) {
        const frame = window.requestAnimationFrame(() => {
          setState({
            status: "ready",
            model: buildLiveJourneyModel({
              timeline,
              question: activeQuestion,
            }),
            cached: true,
          });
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
        if (!payload.ok) throw new Error(payload.error.message);

        const timeline = buildChronoTimeline(
          payload.items,
          payload.retrievedAt,
        );
        if (!timeline) {
          throw new Error("检索结果中没有带日期的可回查来源。");
        }

        writeLiveJourneyCache(activeQuestion, questionId, payload);

        setState({
          status: "ready",
          model: buildLiveJourneyModel({
            timeline,
            question: activeQuestion,
          }),
          cached: payload.meta.cached,
        });
      })
      .catch((error: unknown) => {
        if ((error as { name?: string }).name === "AbortError") return;

        setState({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "当前话题的真实来源暂时不可用。",
        });
      });

    return () => controller.abort();
  }, [
    activeQuestion,
    cacheIdentity,
    questionId,
    requestVersion,
  ]);

  return {
    state,
    question: activeQuestion,
    refresh,
  };
}
