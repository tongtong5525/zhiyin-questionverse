"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { appendJourneyQuestion } from "@/lib/journey-query";
import { journeyStages, type JourneyStageId } from "@/lib/journey-stages";
import { questionStorageKey } from "@/lib/question-identity";
import { Brand } from "./brand";

const navItems = [
  { href: "/", label: "首页" },
  { href: "/explore", label: "探索" },
  { href: "/following", label: "关注" },
  { href: "/me", label: "我的" },
];

const stageByPath = [
  { prefix: "/overview", stage: "overview" },
  { prefix: "/question/postgrad-or-job/overview", stage: "overview" },
  { prefix: "/question/postgrad-or-job/time-machine", stage: "time-machine" },
  { prefix: "/question/postgrad-or-job/epoch-echo", stage: "epoch-echo" },
  { prefix: "/question/postgrad-or-job/factors", stage: "factors" },
  { prefix: "/question/postgrad-or-job/collision", stage: "collision" },
  { prefix: "/question/postgrad-or-job/rethink", stage: "rethink" },
] as const satisfies ReadonlyArray<{
  prefix: string;
  stage: JourneyStageId;
}>;

export function SiteHeader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const question = searchParams.get("q")?.trim() ?? "";
  const questionId = searchParams.get("questionId")?.trim() ?? "";
  const currentStage =
    stageByPath.find(({ prefix }) => pathname.startsWith(prefix))?.stage ??
    null;
  const [visitedStages, setVisitedStages] = useState<number[]>([]);

  useEffect(() => {
    if (!currentStage || !question) return;
    const frame = window.requestAnimationFrame(() => {
      try {
        const key = questionStorageKey(
          "zhiyin-visited-deep-stages",
          question,
          questionId,
        );
        const stored = JSON.parse(window.localStorage.getItem(key) ?? "[]");
        setVisitedStages(
          Array.isArray(stored)
            ? stored.filter(
                (value): value is number =>
                  Number.isInteger(value) &&
                  value >= 1 &&
                  value <= journeyStages.length,
              )
            : [],
        );
      } catch {
        setVisitedStages([]);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [currentStage, question, questionId]);

  return (
    <header className="nav site-header site-header-cosmic">
      <a className="skip-link" href="#top">
        跳到主要内容
      </a>
      <div className="site-header-inner wrap">
        <Brand compact />

        <nav className="main-nav" aria-label="主导航">
          {navItems.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : item.href === "/explore"
                  ? pathname.startsWith("/explore") ||
                    pathname.startsWith("/exhibition") ||
                    pathname.startsWith("/question") ||
                    pathname.startsWith("/topic") ||
                    pathname.startsWith("/hot") ||
                    pathname.startsWith("/timeline") ||
                    pathname.startsWith("/journey")
                  : pathname.startsWith(item.href);

            return (
              <Link
                className={active ? "nav-link is-active" : "nav-link"}
                href={item.href}
                key={item.href}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {currentStage && question && (
          <nav
            className="header-journey-progress"
            aria-label="问题探索六阶段"
          >
            <div className="header-journey-progress-stages">
              {journeyStages.map((item) => {
                const active = item.id === currentStage;
                const number = Number(item.number);
                const complete =
                  visitedStages.includes(number) && !active;
                return (
                  <Link
                    className={`${active ? "is-active" : ""}${
                      complete ? " is-complete" : ""
                    }`}
                    href={appendJourneyQuestion(
                      item.href,
                      question,
                      questionId,
                    )}
                    aria-current={active ? "step" : undefined}
                    key={item.id}
                  >
                    <i aria-hidden="true" />
                    <span>
                      {item.number} {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
            <Link
              className="header-journey-progress-end"
              href="/"
              aria-label="结束本次探索并返回首页"
            >
              结束本次探索
            </Link>
          </nav>
        )}

        <div className="header-meta">
          <Link
            className="header-question-search"
            href="/explore"
            aria-label="搜索感兴趣的话题"
          >
            <svg viewBox="0 0 22 22" aria-hidden="true">
              <circle cx="10" cy="10" r="6.5" />
              <path d="m15 15 4 4" />
            </svg>
            <span>搜索你感兴趣的话题...</span>
          </Link>
          <Link className="notification-link" href="/notifications">
            <svg viewBox="0 0 22 22" aria-hidden="true">
              <path d="M6.5 8.5a4.5 4.5 0 0 1 9 0v3.2l1.7 2.6H4.8l1.7-2.6V8.5ZM9 17h4" />
            </svg>
            <span>通知</span>
          </Link>
          <Link
            className="header-profile"
            href="/me"
            aria-label="进入我的探索"
          >
            <span aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="8" r="3.2" />
                <path d="M5.5 19c.8-3.5 3-5.3 6.5-5.3s5.7 1.8 6.5 5.3" />
                <circle cx="18.4" cy="5.8" r="1.2" />
              </svg>
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
