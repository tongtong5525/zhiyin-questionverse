"use client";

import Link from "next/link";
import {
  useEffect,
  type ReactNode,
} from "react";
import {
  getJourneyStage,
  journeyStages,
  stageIndexById,
  type JourneyStageId,
} from "@/lib/journey-stages";
import { recordExploration } from "@/lib/exploration-client";
import { appendJourneyQuestion } from "@/lib/journey-query";
import {
  questionStorageIdentity,
  questionStorageKey,
} from "@/lib/question-identity";
import { CosmicStarfield } from "../cosmic-starfield";

export function JourneyFrame({
  stage,
  question,
  questionId,
  children,
}: {
  stage: JourneyStageId;
  question?: string;
  questionId?: string;
  children: ReactNode;
}) {
  const current = getJourneyStage(stage);
  const questionTitle = question?.trim() || "当前问题";
  const currentIndex = stageIndexById[stage];
  const immersive =
    stage === "time-machine" ||
    stage === "epoch-echo" ||
    stage === "factors" ||
    stage === "collision" ||
    stage === "rethink";
  const previous = journeyStages[currentIndex - 1];
  const next = journeyStages[currentIndex + 1];
  useEffect(() => {
    let storedStages: JourneyStageId[] = [];
    const visitedStorageKey = questionStorageKey(
      "zhiyin-visited-deep-stages",
      questionTitle,
      questionId,
    );
    try {
      const stored = JSON.parse(
        window.localStorage.getItem(visitedStorageKey) ?? "[]",
      );
      if (Array.isArray(stored)) {
        storedStages = stored
          .map((value) => {
            if (typeof value === "number") return value;
            return journeyStages.findIndex((item) => item.id === value) + 1;
          })
          .filter((value) => value >= 1 && value <= journeyStages.length)
          .map((value) => journeyStages[value - 1].id);
      }
    } catch {
      storedStages = [];
    }

    const mergedStages = Array.from(new Set([...storedStages, stage]));
    const mergedNumbers = mergedStages.map(
      (value) => journeyStages.findIndex((item) => item.id === value) + 1,
    );
    window.localStorage.setItem(
      visitedStorageKey,
      JSON.stringify(mergedNumbers),
    );

    recordExploration({
      id: questionStorageIdentity(questionTitle, questionId),
      questionId,
      question: questionTitle,
      eyebrow: `第 ${current.number} 阶段 · ${current.label}`,
      href: appendJourneyQuestion(current.href, question, questionId),
    });
  }, [
    current.href,
    current.label,
    current.number,
    question,
    questionId,
    questionTitle,
    stage,
  ]);

  return (
    <main
      className={`journey-page ${immersive ? "is-immersive" : ""}`}
      id="top"
      tabIndex={-1}
      data-stage={stage}
    >
      <a className="journey-skip-link" href="#journey-content">
        跳至当前探索内容
      </a>
      <CosmicStarfield />
      <div className="journey-atmosphere" aria-hidden="true" />
      <div className="journey-celestial-field" aria-hidden="true">
        <span className="journey-celestial-arch" />
        <span className="journey-celestial-orb" />
        <i className="journey-orbit journey-orbit-a" />
        <i className="journey-orbit journey-orbit-b" />
        <i className="journey-orbit journey-orbit-c" />
        <b className="journey-mist journey-mist-a" />
        <b className="journey-mist journey-mist-b" />
      </div>

      <section
        className="journey-frame wrap"
        aria-label={`${questionTitle}，第 ${current.number} 阶段`}
      >
        <header className="journey-context">
          <Link
            href={
              question
                ? appendJourneyQuestion("/explore", question, questionId)
                : "/"
            }
            aria-label={question ? "返回来源检索" : "返回任意门大厅"}
          >
            <span className="journey-context-long">
              {question ? "← 返回来源检索" : "← 返回任意门大厅"}
            </span>
            <span className="journey-context-short">
              {question ? "← 来源" : "← 大厅"}
            </span>
          </Link>
          <strong>{questionTitle}</strong>
          <div>
            <Link
              href={appendJourneyQuestion(
                "/question/postgrad-or-job/time-machine",
                question,
                questionId,
              )}
            >
              问题入口
            </Link>
            <Link href="/me">我的探索</Link>
          </div>
        </header>

        <div className="journey-main" id="journey-content" tabIndex={-1}>
          {children}
        </div>

        <footer className="journey-stage-footer">
          <div className="journey-stage-caption">
            <span>
              {current.number} / {String(journeyStages.length).padStart(2, "0")}
            </span>
            <p>{current.question}</p>
          </div>
          <div className="journey-stage-actions">
            {previous ? (
              <Link
                className="journey-prev"
                href={appendJourneyQuestion(
                  previous.href,
                  question,
                  questionId,
                )}
              >
                ← {previous.label}
              </Link>
            ) : (
              <Link className="journey-prev" href="/">
                ← 任意门大厅
              </Link>
            )}
            {next ? (
              <Link
                className="journey-next"
                href={appendJourneyQuestion(next.href, question, questionId)}
              >
                继续前往 {next.label}
                <span aria-hidden="true">→</span>
              </Link>
            ) : (
              <Link className="journey-next" href="/me">
                查看我的探索树
                <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        </footer>
      </section>
    </main>
  );
}

export function JourneySectionHead({
  eyebrow,
  title,
  lead,
  align = "left",
}: {
  eyebrow: string;
  title: ReactNode;
  lead?: string;
  align?: "left" | "center";
}) {
  return (
    <header className={`journey-section-head is-${align}`}>
      <span className="journey-overline">{eyebrow}</span>
      <h1>{title}</h1>
      {lead ? <p>{lead}</p> : null}
    </header>
  );
}

export function SampleDataNote({
  children,
  label = "示例数据",
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <aside className="journey-sample-note">
      <strong>{label}</strong>
      <span>{children}</span>
    </aside>
  );
}

