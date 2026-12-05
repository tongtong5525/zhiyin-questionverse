"use client";

import { useEffect } from "react";
import type { JourneyStageId } from "@/lib/journey-stages";
import { recordExploration } from "@/lib/exploration-client";
import { appendJourneyQuestion } from "@/lib/journey-query";
import { questionStorageIdentity } from "@/lib/question-identity";
import {
  DEFAULT_EMBEDDED_CHROME,
  EmbeddedTreaFrame,
} from "@/app/components/embedded-trea-frame";
import "./three-journey.css";

const stageFiles = {
  factors: "04-origin.html",
  collision: "05-collision.html",
  rethink: "06-archive.html",
} as const;

const stageLabels = {
  factors: "成因探索",
  collision: "观点碰撞",
  rethink: "重新认识",
} as const;

export function TreaStaticStage({
  stage,
  question,
  questionId,
}: {
  stage: Extract<JourneyStageId, "factors" | "collision" | "rethink">;
  question?: string;
  questionId?: string;
}) {
  const params = new URLSearchParams();
  if (question?.trim()) params.set("q", question.trim());
  if (questionId?.trim()) params.set("questionId", questionId.trim());
  const query = params.toString();
  const source = `/trea/journey-stage-runtime/${stageFiles[stage]}${
    query ? `?${query}` : ""
  }`;

  useEffect(() => {
    if (!question?.trim()) return;
    recordExploration({
      id: questionStorageIdentity(question, questionId),
      questionId,
      question: question.trim(),
      eyebrow: `知因六阶段 · ${stageLabels[stage]}`,
      href: appendJourneyQuestion(
        `/question/postgrad-or-job/${stage}`,
        question,
        questionId,
      ),
    });
  }, [question, questionId, stage]);

  return (
    <main className="trea-static-stage-page">
      <EmbeddedTreaFrame
        className="trea-static-stage-frame"
        src={source}
        title={`${stage} · 知因问题探索`}
        loading="eager"
        chromeSelectors={[...DEFAULT_EMBEDDED_CHROME, ".nav"]}
      />
    </main>
  );
}
