"use client";

import { useEffect } from "react";
import { recordExploration } from "@/lib/exploration-client";
import { appendJourneyQuestion } from "@/lib/journey-query";
import { questionStorageIdentity } from "@/lib/question-identity";
import { EmbeddedTreaFrame } from "@/app/components/embedded-trea-frame";
import "./three-journey.css";

export function TreaTimeMachineStage({
  question,
  questionId,
}: {
  question?: string;
  questionId?: string;
}) {
  const params = new URLSearchParams();
  if (question?.trim()) params.set("q", question.trim());
  if (questionId?.trim()) params.set("questionId", questionId.trim());
  const query = params.toString();
  const source = `/trea/time-machine-runtime/index.html${
    query ? `?${query}` : ""
  }`;

  useEffect(() => {
    if (!question?.trim()) return;
    recordExploration({
      id: questionStorageIdentity(question, questionId),
      questionId,
      question: question.trim(),
      eyebrow: "知因六阶段 · 时光机",
      href: appendJourneyQuestion(
        "/question/postgrad-or-job/time-machine",
        question,
        questionId,
      ),
    });
  }, [question, questionId]);

  return (
    <main className="trea-static-stage-page">
      <EmbeddedTreaFrame
        className="trea-static-stage-frame"
        src={source}
        title={question ? `时光机 · ${question}` : "时光机 · 问题探索"}
        loading="eager"
        chromeSelectors={[
          ".journey-global-nav",
          "body > header.nav",
          "body > header.topbar",
          "body > .brand",
        ]}
      />
    </main>
  );
}
