"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  compareJourneyViewpoints,
  type JourneyViewpoint,
  type LiveJourneyModel,
} from "@/lib/live-journey-model";
import { appendJourneyQuestion } from "@/lib/journey-query";
import { questionStorageKey } from "@/lib/question-identity";
import { ViewpointFavoriteButton } from "@/app/components/viewpoint-favorite-button";
import { JourneyFrame, JourneySectionHead } from "./journey-frame";
import { useLiveJourney } from "./use-live-journey";
import "./viewpoint-overview.css";

type FocusGroup = {
  id: string;
  label: string;
  sources: JourneyViewpoint[];
};

type SavedInitialView = {
  text: string;
  savedAt: string;
};

const nodePositions = [
  { x: 20, y: 27 },
  { x: 77, y: 23 },
  { x: 82, y: 68 },
  { x: 31, y: 76 },
];

function focusGroups(model: LiveJourneyModel): FocusGroup[] {
  const groups = new Map<string, JourneyViewpoint[]>();
  for (const viewpoint of model.viewpoints) {
    for (const tag of viewpoint.tags) {
      const sources = groups.get(tag) ?? [];
      if (!sources.some((source) => source.id === viewpoint.id)) {
        sources.push(viewpoint);
      }
      groups.set(tag, sources);
    }
  }

  return [...groups.entries()]
    .filter(([label]) => label !== "公开叙述" || groups.size === 1)
    .sort(
      (left, right) =>
        right[1].length - left[1].length ||
        left[0].localeCompare(right[0], "zh-CN"),
    )
    .slice(0, 4)
    .map(([label, sources], index) => ({
      id: `focus-${index + 1}`,
      label,
      sources,
    }));
}

function shortText(value: string, limit = 160) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > limit
    ? `${normalized.slice(0, limit).trimEnd()}…`
    : normalized;
}

function sourceTime(value?: string) {
  if (!value) return "检索时间未提供";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function InitialJudgement({
  storageKey,
}: {
  storageKey: string;
}) {
  const [text, setText] = useState("");
  const [saved, setSaved] = useState<SavedInitialView | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    try {
      const stored = JSON.parse(
        window.localStorage.getItem(storageKey) ?? "null",
      ) as SavedInitialView | null;
      if (stored?.text?.trim()) {
        const frame = window.requestAnimationFrame(() => {
          setText(stored.text);
          setSaved(stored);
        });
        return () => window.cancelAnimationFrame(frame);
      }
    } catch {
      // A blocked or invalid local entry leaves the optional field empty.
    }
  }, [storageKey]);

  function save() {
    const normalized = text.trim();
    if (!normalized) {
      setStatus("先写下一句你此刻的判断，再保存。");
      return;
    }
    const next = {
      text: normalized,
      savedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      setSaved(next);
      setStatus("已保存到本次探索。");
    } catch {
      setStatus("浏览器存储不可用，这句判断未能保存。");
    }
  }

  return (
    <section className="overview-initial" aria-labelledby="overview-initial-title">
      <div>
        <span className="overview-kicker">OPTIONAL · YOUR STARTING POINT</span>
        <h2 id="overview-initial-title">先留下你此刻的判断</h2>
        <p>可选。只有保存后，重新认识阶段才会引用你的初始判断。</p>
      </div>
      <div className="overview-initial-form">
        <label htmlFor="overview-initial-input">我的初始判断</label>
        <textarea
          id="overview-initial-input"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setStatus("");
          }}
          maxLength={500}
          placeholder="例如：我更看重先进入真实岗位获得反馈，但愿意保留继续深造的可能。"
        />
        <div>
          <button type="button" onClick={save}>
            {saved ? "更新初始判断" : "保存初始判断"}
          </button>
          <small>
            {saved
              ? `已保存 · ${new Date(saved.savedAt).toLocaleString("zh-CN")}`
              : "未填写时，不会出现前后变化"}
          </small>
        </div>
        <p role="status" aria-live="polite">
          {status}
        </p>
      </div>
    </section>
  );
}

export function ViewpointOverviewStage({
  question,
  questionId,
}: {
  question: string;
  questionId: string;
}) {
  const journey = useLiveJourney(question, questionId);
  const [activeFocusId, setActiveFocusId] = useState("");
  const initialViewKey = questionStorageKey(
    "zhiyin-initial-view",
    question,
    questionId,
  );

  const groups = useMemo(
    () =>
      journey.state.status === "ready"
        ? focusGroups(journey.state.model)
        : [],
    [journey.state],
  );
  const activeFocus =
    groups.find((group) => group.id === activeFocusId) ?? groups[0];

  useEffect(() => {
    if (groups.length === 0) return;
    const frame = window.requestAnimationFrame(() => {
      setActiveFocusId((current) =>
        groups.some((group) => group.id === current)
          ? current
          : groups[0].id,
      );
    });
    return () => window.cancelAnimationFrame(frame);
  }, [groups]);

  const comparisons = useMemo(() => {
    const result: Array<{
      id: string;
      left: JourneyViewpoint;
      right: JourneyViewpoint;
      typeLabel: string;
      shared: string;
      difference: string;
      limitation: string;
    }> = [];

    for (let leftIndex = 0; leftIndex < groups.length; leftIndex += 1) {
      for (
        let rightIndex = leftIndex + 1;
        rightIndex < groups.length;
        rightIndex += 1
      ) {
        const left = groups[leftIndex].sources[0];
        const right = groups[rightIndex].sources.find(
          (source) => source.id !== left?.id,
        );
        if (!left || !right) continue;
        const analysis = compareJourneyViewpoints(left, right);
        result.push({
          id: `${left.id}-${right.id}`,
          left,
          right,
          typeLabel: analysis.typeLabel,
          shared: analysis.sharedBasis,
          difference: analysis.coreDivergence,
          limitation: analysis.limitations,
        });
        if (result.length >= 2) return result;
      }
    }
    return result;
  }, [groups]);

  return (
    <JourneyFrame
      stage="overview"
      question={question}
      questionId={questionId}
    >
      <div className="viewpoint-overview">
        <JourneySectionHead
          eyebrow="STAGE 01 · SOURCE-BASED OVERVIEW"
          title={
            <>
              先看清真实来源，
              <span className="overview-title-accent">再谈立场。</span>
            </>
          }
        />

        {journey.state.status === "loading" && (
          <section className="overview-state" role="status">
            <span>SOURCE SYNC · 观点速览</span>
            <h2>正在整理当前问题的真实来源</h2>
            <p>读取回答、作者、发布时间与原文链接，再组织讨论焦点。</p>
            <i aria-hidden="true" />
          </section>
        )}

        {journey.state.status === "error" && (
          <section className="overview-state is-error" role="alert">
            <span>SOURCE UNAVAILABLE</span>
            <h2>暂时无法建立当前问题的观点速览</h2>
            <p>{journey.state.message}</p>
            <button type="button" onClick={journey.refresh}>
              重新检索
            </button>
          </section>
        )}

        {journey.state.status === "ready" && (
          <>
            <div className="overview-source-state">
              <span aria-hidden="true" />
              <div>
                <strong>
                  {journey.state.model.sourceLabel} ·{" "}
                  {journey.state.model.sources.length} 条可回查来源
                </strong>
                <small>
                  检索于 {sourceTime(journey.state.model.retrievedAt)} ·
                  标题、作者、来源发布时间和摘要来自本次检索；完整正文请打开原文核验。
                </small>
              </div>
              <button type="button" onClick={journey.refresh}>
                刷新来源
              </button>
            </div>

            {groups.length === 0 ? (
              <section className="overview-empty">
                <span>资料不足</span>
                <h2>当前来源还不足以形成稳定的讨论焦点</h2>
                <p>
                  资料不足时不生成观点。可以返回来源检索，换一个更具体的问题或稍后刷新。
                </p>
                <Link
                  href={appendJourneyQuestion(
                    "/explore",
                    question,
                    questionId,
                  )}
                >
                  返回来源检索
                </Link>
              </section>
            ) : (
              <>
                <section
                  className={`overview-atlas ${
                    groups.length === 1 ? "is-single-reading" : ""
                  }`}
                  aria-label={
                    groups.length === 1 ? "主要讨论焦点" : undefined
                  }
                  aria-labelledby={
                    groups.length > 1 ? "overview-atlas-title" : undefined
                  }
                >
                  {groups.length > 1 && (
                    <div className="overview-map">
                      <header>
                        <span>DISCUSSION ATLAS</span>
                        <strong id="overview-atlas-title">主要讨论焦点</strong>
                        <small>选择焦点，阅读本次来源如何进入同一问题。</small>
                      </header>
                      <div className="overview-map-field">
                        <svg aria-hidden="true" viewBox="0 0 100 100">
                          <ellipse cx="50" cy="50" rx="39" ry="31" />
                          <ellipse cx="50" cy="50" rx="30" ry="39" />
                          {groups.map((group, index) => {
                            const position =
                              nodePositions[index] ?? nodePositions[0];
                            return (
                              <line
                                key={group.id}
                                x1="50"
                                y1="50"
                                x2={position.x}
                                y2={position.y}
                                className={
                                  group.id === activeFocus?.id ? "is-active" : ""
                                }
                              />
                            );
                          })}
                        </svg>
                        <div className="overview-map-core">
                          <span>当前问题</span>
                          <strong>{shortText(question, 52)}</strong>
                        </div>
                        {groups.map((group, index) => {
                          const position =
                            nodePositions[index] ?? nodePositions[0];
                          return (
                            <button
                              type="button"
                              className={`overview-focus-node ${
                                group.id === activeFocus?.id ? "is-active" : ""
                              }`}
                              style={
                                {
                                  "--focus-x": `${position.x}%`,
                                  "--focus-y": `${position.y}%`,
                                } as CSSProperties
                              }
                              onClick={() => setActiveFocusId(group.id)}
                              aria-pressed={group.id === activeFocus?.id}
                              key={group.id}
                            >
                              <i aria-hidden="true" />
                              <strong>{group.label}</strong>
                              <small>{group.sources.length} 条来源涉及</small>
                            </button>
                          );
                        })}
                      </div>
                      <footer>
                        <span>
                          焦点由来源文字中的稳定主题归纳，未自动判定支持、反对或条件成立。
                        </span>
                        <span>{groups.length} 个可比较焦点</span>
                      </footer>
                    </div>
                  )}

                  {activeFocus && (
                    <article className="overview-reading">
                      <header>
                        <span>系统主题归纳 · 未判定作者立场</span>
                        <strong>{activeFocus.label}</strong>
                        <small>
                          {activeFocus.sources.length} 条本次来源涉及这一焦点
                        </small>
                      </header>
                      <p className="overview-reading-note">
                        与这一焦点相关的来源摘要，可回到原文继续核对。
                      </p>
                      <div className="overview-reading-sources">
                        {activeFocus.sources.slice(0, 4).map((source) => (
                          <section key={source.id}>
                            <div>
                              <span>{source.contentType}</span>
                              <span>来源发布时间 {source.dateLabel}</span>
                              <ViewpointFavoriteButton
                                question={question}
                                questionId={questionId}
                                viewpointId={source.id}
                                title={source.title}
                                compact
                              />
                            </div>
                            <h3>{source.author}</h3>
                            <p>{source.fullExcerpt}</p>
                            <div>
                              <small>{source.sourceTitle}</small>
                              <a
                                href={source.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                              >
                                打开原文 ↗
                              </a>
                            </div>
                          </section>
                        ))}
                      </div>
                      <footer>
                        <span>来源公开内容摘要</span>
                        <span>系统主题归纳</span>
                        <Link
                          href={appendJourneyQuestion(
                            "/question/postgrad-or-job/time-machine",
                            question,
                            questionId,
                          )}
                        >
                          沿来源时间继续
                          <span aria-hidden="true">→</span>
                        </Link>
                      </footer>
                    </article>
                  )}
                </section>

                <section className="overview-comparisons" aria-labelledby="overview-comparison-title">
                  <header>
                    <span>SHARED FOCUS / POSSIBLE DIVERGENCE</span>
                    <h2 id="overview-comparison-title">共同关注，不等于意见相同</h2>
                    <p>以下比较来源摘要中清楚出现的关注焦点。</p>
                  </header>
                  {comparisons.length > 0 ? (
                    <div>
                      {comparisons.map((comparison) => (
                        <article key={comparison.id}>
                          <span>{comparison.typeLabel}</span>
                          <h3>
                            {comparison.left.author} × {comparison.right.author}
                          </h3>
                          <dl>
                            <div>
                              <dt>共同点</dt>
                              <dd>{comparison.shared}</dd>
                            </div>
                            <div>
                              <dt>可比较分歧</dt>
                              <dd>{comparison.difference}</dd>
                            </div>
                            <div>
                              <dt>核验限制</dt>
                              <dd>{comparison.limitation}</dd>
                            </div>
                          </dl>
                          <div>
                            <a
                              href={comparison.left.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {comparison.left.contentType} · {comparison.left.author} ↗
                            </a>
                            <a
                              href={comparison.right.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {comparison.right.contentType} · {comparison.right.author} ↗
                            </a>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="overview-comparison-empty">
                      当前来源不足以稳定比较两个焦点。
                    </p>
                  )}
                </section>

                <InitialJudgement storageKey={initialViewKey} />
              </>
            )}
          </>
        )}
      </div>
    </JourneyFrame>
  );
}
