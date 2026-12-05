"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { KnowledgeTree } from "./knowledge-tree";
import { getVisitorId, loadFollows } from "@/lib/follow-client";
import type { FollowStatus, ServerFollow } from "@/lib/follow-types";
import {
  loadExplorations,
  type ExplorationVisit,
} from "@/lib/exploration-client";
import { appendJourneyQuestion } from "@/lib/journey-query";
import {
  normalizePersonalState,
  type PersonalContribution,
  type PersonalStorageEntry,
} from "@/lib/personal-state";
import { question } from "@/lib/question-data";

type Contribution = PersonalContribution;

const statusLabels: Record<FollowStatus, string> = {
  up_to_date: "暂无新变化",
  updated: "有新进展",
  check_failed: "上次检查失败",
};

function contributionLink(
  item: Pick<Contribution, "slug" | "title" | "questionId">,
) {
  if (
    item.slug === question.slug ||
    (item.questionId === "00000000-0000-4000-8000-000000000001" &&
      item.title === question.title)
  ) {
    return appendJourneyQuestion(
      `/question/${question.slug}`,
      item.title,
      item.questionId,
    );
  }
  return appendJourneyQuestion("/explore", item.title, item.questionId);
}

export function MeDashboard() {
  const [follows, setFollows] = useState<ServerFollow[]>([]);
  const [visits, setVisits] = useState<ExplorationVisit[]>([]);
  const [judgments, setJudgments] = useState<Contribution[]>([]);
  const [saved, setSaved] = useState<Contribution[]>([]);
  const [special, setSpecial] = useState<Contribution[]>([]);
  const [visitorLabel, setVisitorLabel] = useState("匿名探索者");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      const localVisits = loadExplorations();
      const visitorId = getVisitorId();
      const entries: PersonalStorageEntry[] = [];

      for (let index = 0; index < window.localStorage.length; index += 1) {
        const key = window.localStorage.key(index);
        if (!key) continue;
        if (
          key.startsWith("questionverse:judgment:") ||
          key.startsWith("questionverse:saved:") ||
          key.startsWith("questionverse:special:")
        ) {
          entries.push({
            key,
            value: window.localStorage.getItem(key),
          });
        }
      }
      const normalized = normalizePersonalState({
        entries,
        visits: localVisits,
        canonicalQuestion: {
          slug: question.slug,
          title: question.title,
          questionId: "00000000-0000-4000-8000-000000000001",
        },
      });

      try {
        const serverFollows = await loadFollows();
        if (active) setFollows(serverFollows);
      } catch {
        if (active) setFollows([]);
      }

      if (active) {
        setVisits(localVisits);
        setJudgments(normalized.judgments);
        setSaved(normalized.saved);
        setSpecial(normalized.special);
        setVisitorLabel(`探索者 ${visitorId.slice(0, 8).toUpperCase()}`);
        setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  const latestVisit = visits[0];
  return (
    <div className="me-shell">
      <header className="me-hero">
        <div>
          <div className="cosmic-kicker">
            <span>PERSONAL QUESTION TREE</span>
            <i />
            <span>匿名探索空间</span>
          </div>
          <h1>
            我的
            <span>探索树</span>
          </h1>
          <p>
            你追问过什么、正在关注什么、留下了哪些判断，都在这里继续生长。
          </p>
          <div className="me-identity">
            <span>{visitorLabel}</span>
            <Link href="/notifications">打开消息中心</Link>
          </div>
        </div>
        <div className="me-stats">
          <span>
            <strong>{loading ? "—" : visits.length}</strong>
            探索足迹
          </span>
          <span>
            <strong>{loading ? "—" : follows.length}</strong>
            正在关注
          </span>
          <span>
            <strong>{loading ? "—" : judgments.length}</strong>
            我的判断
          </span>
        </div>
      </header>

      <Link className="me-garden-entry" href="/garden">
        <span className="me-garden-emblem" aria-hidden="true">
          ✦
        </span>
        <span className="me-garden-copy">
          <small>MAGIC GARDEN · YOUR GROWTH TREE</small>
          <strong>进入我的魔法庭院</strong>
          <span>每一次完整问题探索，都会让粒子橡树长出新的枝叶与星辰。</span>
        </span>
        <span className="me-garden-arrow" aria-hidden="true">
          观察成长树
          <i>→</i>
        </span>
      </Link>

      <KnowledgeTree
        visits={visits}
        completedIds={[...new Set(judgments.map((judgment) => judgment.identity))]}
        loading={loading}
      />

      <div className="me-grid">
        <section className="me-panel me-continue">
          <div className="me-panel-head">
            <div>
              <span className="cosmic-overline">CONTINUE EXPLORING</span>
              <h2>继续探索</h2>
            </div>
            <Link href="/journey">完整星图</Link>
          </div>
          {latestVisit ? (
            <Link className="me-continue-card" href={latestVisit.href}>
              <span>上次抵达</span>
              <strong>{latestVisit.question}</strong>
              <small>{latestVisit.eyebrow}</small>
              <i>继续</i>
            </Link>
          ) : (
            <div className="me-empty">
              <h3>还没有探索足迹</h3>
              <p>回到任意门大厅，选择一棵主题探索树。</p>
              <Link href="/">返回探索</Link>
            </div>
          )}
        </section>

        <section className="me-panel">
          <div className="me-panel-head">
            <div>
              <span className="cosmic-overline">WATCHING</span>
              <h2>正在关注</h2>
            </div>
            <Link href="/following">管理</Link>
          </div>
          {follows.length > 0 ? (
            <div className="me-follow-list">
              {follows.map((follow) => (
                <Link
                  key={follow.questionId}
                  href={
                    follow.slug === question.slug
                      ? appendJourneyQuestion(
                          `/question/${follow.slug}`,
                          follow.title,
                          follow.questionId,
                        )
                      : appendJourneyQuestion(
                          "/explore",
                          follow.title,
                          follow.questionId,
                        )
                  }
                >
                  <span
                    className={
                      follow.status === "updated"
                        ? "me-follow-dot is-updated"
                        : "me-follow-dot"
                    }
                  />
                  <span>
                    <strong>{follow.title}</strong>
                    <small>{statusLabels[follow.status]}</small>
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="me-empty compact">
              <p>还没有关注的问题。</p>
              <Link href="/topic/education-growth">从教育开始</Link>
            </div>
          )}
        </section>

        <section className="me-panel">
          <div className="me-panel-head">
            <div>
              <span className="cosmic-overline">SAVED & SPECIAL</span>
              <h2>收藏与特别关注</h2>
            </div>
          </div>
          <div className="me-collection-list">
            {saved.map((item) => (
              <Link
                href={contributionLink(item)}
                key={item.key}
              >
                <span>收藏</span>
                <strong>{item.title}</strong>
              </Link>
            ))}
            {special.map((item) => (
              <Link
                href={contributionLink(item)}
                key={item.key}
              >
                <span>特别关注</span>
                <strong>{item.title}</strong>
              </Link>
            ))}
            {saved.length === 0 && special.length === 0 && (
              <p className="me-muted">收藏问题，或在问题树中设置为特别关注。</p>
            )}
          </div>
        </section>

        <section className="me-panel me-judgments">
          <div className="me-panel-head">
            <div>
              <span className="cosmic-overline">MY JUDGMENT</span>
              <h2>我的判断</h2>
            </div>
          </div>
          {judgments.length > 0 ? (
            judgments.map((judgment) => (
              <Link
                href={contributionLink(judgment)}
                key={judgment.key}
              >
                <span>{judgment.title}</span>
                <p>{judgment.text}</p>
              </Link>
            ))
          ) : (
            <p className="me-muted">进入问题探索树的最后一层，写下你的判断。</p>
          )}
        </section>

      </div>
    </div>
  );
}
