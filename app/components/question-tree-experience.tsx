"use client";

import Link from "next/link";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useState,
} from "react";
import { FavoriteButton } from "./favorite-button";
import { ViewpointFavoriteButton } from "./viewpoint-favorite-button";
import {
  getSourcesFor,
  question,
  sources,
  stanceMeta,
  viewpoints,
} from "@/lib/question-data";
import { recordExploration } from "@/lib/exploration-client";
import { appendJourneyQuestion } from "@/lib/journey-query";
import {
  questionIdentityKey,
  questionStorageKey,
} from "@/lib/question-identity";

const layers = [
  {
    id: "surface",
    label: "表层问题",
    kicker: "LAYER 01 · THE QUESTION",
    title: "这个问题真正在问什么？",
  },
  {
    id: "concepts",
    label: "概念拆解",
    kicker: "LAYER 02 · CONCEPTS",
    title: "先把“取代”和“教师”拆开",
  },
  {
    id: "disagreement",
    label: "为什么分歧",
    kicker: "LAYER 03 · DISAGREEMENT",
    title: "不同答案，站在不同的前提上",
  },
  {
    id: "history",
    label: "过去怎么想",
    kicker: "LAYER 04 · BEFORE",
    title: "过去的答案，如何被重新提问",
  },
  {
    id: "turning",
    label: "转折时刻",
    kicker: "LAYER 05 · TURNING POINTS",
    title: "哪些变化让旧判断开始松动",
  },
  {
    id: "today",
    label: "今天怎么想",
    kicker: "LAYER 06 · NOW",
    title: "今天仍能被核对的真实讨论",
  },
  {
    id: "root",
    label: "背后的问题",
    kicker: "LAYER 07 · ROOT TENSION",
    title: "争论的从来不只是岗位",
  },
  {
    id: "judgment",
    label: "我的判断",
    kicker: "LAYER 08 · YOUR VIEW",
    title: "最后，答案由你自己写下",
  },
] as const;

const treeNodes = [
  { x: 50, y: 88 },
  { x: 24, y: 68 },
  { x: 76, y: 68 },
  { x: 14, y: 43 },
  { x: 50, y: 46 },
  { x: 86, y: 43 },
  { x: 35, y: 18 },
  { x: 68, y: 18 },
];

const treeEdges = [
  [0, 1],
  [0, 2],
  [1, 3],
  [1, 4],
  [2, 4],
  [2, 5],
  [3, 6],
  [4, 6],
  [4, 7],
  [5, 7],
];

const concepts = [
  {
    term: "取代",
    text: "取代的是一个任务、一个岗位，还是一种责任关系？三种对象的答案完全不同。",
  },
  {
    term: "教师职能",
    text: "讲授、诊断、管理、陪伴、评价和育人，并不是同一种可以被整体自动化的工作。",
  },
  {
    term: "教学场景",
    text: "基础教育、职业教育和大学教育对关系、管理与专业判断的要求并不相同。",
  },
  {
    term: "责任边界",
    text: "模型可以提出建议，但谁对错误、偏见与教育后果承担最终责任？",
  },
];

const eras = [
  {
    era: "早期教育技术",
    claim: "技术主要被看作传递资源的工具",
    shift: "争论集中在可及性与效率：课程能否被送到更多人面前。",
  },
  {
    era: "生成式 AI 进入课堂",
    claim: "机器开始参与内容生成与对话",
    shift: "争论从资源转向任务：备课、讲解、反馈与评价能否自动化。",
  },
  {
    era: "今天的重新提问",
    claim: "问题逐渐从替代转向重新分工",
    shift: "教师的关系、判断和责任被重新看见，但具体边界仍没有共识。",
  },
];

function SourceLinks({ viewId }: { viewId: string }) {
  const viewpoint = viewpoints.find((item) => item.id === viewId);
  if (!viewpoint) return null;

  return (
    <div className="tree-source-links">
      {getSourcesFor(viewpoint).map((source) => (
        <a
          href={source.url}
          target="_blank"
          rel="noreferrer"
          key={source.id}
          title={source.excerpt}
        >
          {source.author} · {source.title}
          <span>↗</span>
        </a>
      ))}
    </div>
  );
}

export function QuestionTreeExperience({
  questionId,
  questionText = question.title,
}: {
  questionId?: string;
  questionText?: string;
}) {
  const [active, setActive] = useState(0);
  const [maxUnlocked, setMaxUnlocked] = useState(0);
  const [judgment, setJudgment] = useState("");
  const [saved, setSaved] = useState(false);
  const [special, setSpecial] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const questionTitle = questionText || question.title;
  const canReadLegacyTreeState =
    questionIdentityKey(questionTitle) ===
      questionIdentityKey(question.title) &&
    (!questionId || questionId === "00000000-0000-4000-8000-000000000001");
  const treeKey = useCallback(
    (prefix: string) =>
      questionStorageKey(prefix, questionTitle, questionId),
    [questionId, questionTitle],
  );

  const readTreeState = useCallback(
    (prefix: string) => {
      const scopedKey = treeKey(prefix);
      const scopedValue = window.localStorage.getItem(scopedKey);
      if (scopedValue !== null) return scopedValue;
      if (!canReadLegacyTreeState) return null;

      const legacyKey = `${prefix}:${question.slug}`;
      const legacyValue = window.localStorage.getItem(legacyKey);
      if (legacyValue !== null) {
        window.localStorage.setItem(scopedKey, legacyValue);
      }
      return legacyValue;
    },
    [canReadLegacyTreeState, treeKey],
  );

  const writeTreeState = useCallback(
    (prefix: string, value: string) => {
      window.localStorage.setItem(treeKey(prefix), value);
    },
    [treeKey],
  );

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const savedProgress = Number(
        readTreeState("questionverse:tree"),
      );
      if (Number.isFinite(savedProgress)) {
        setMaxUnlocked(Math.min(layers.length - 1, Math.max(0, savedProgress)));
      }
      setJudgment(
        readTreeState("questionverse:judgment") ?? "",
      );
      setSpecial(
        readTreeState("questionverse:special") === "1",
      );
      setBookmarked(
        readTreeState("questionverse:saved") === "1",
      );
    });
    recordExploration({
      id: question.slug,
      questionId,
      question: questionTitle,
      eyebrow: "精编探索树",
      href: appendJourneyQuestion(
        `/question/${question.slug}`,
        questionTitle,
        questionId,
      ),
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    questionId,
    questionTitle,
    readTreeState,
  ]);

  function openLayer(index: number) {
    if (index <= maxUnlocked) {
      setActive(index);
    }
  }

  function continueDeeper() {
    const next = Math.min(active + 1, layers.length - 1);
    setMaxUnlocked((current) => Math.max(current, next));
    setActive(next);
    writeTreeState("questionverse:tree", String(next));
  }

  function saveJudgment() {
    writeTreeState("questionverse:judgment", judgment.trim());
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  }

  function toggleLocalAction(
    type: "special" | "saved",
    value: boolean,
  ) {
    writeTreeState(`questionverse:${type}`, value ? "1" : "0");
    if (type === "special") setSpecial(value);
    if (type === "saved") setBookmarked(value);
  }

  const currentLayer = layers[active];

  return (
    <div className="tree-page-shell">
      <nav className="breadcrumb" aria-label="面包屑">
        <Link href="/topic/education-growth">教育</Link>
        <span>/</span>
        <span>问题探索树</span>
      </nav>

      <header className="tree-hero">
        <div>
          <div className="cosmic-kicker">
            <span>QUESTION TREE</span>
            <i />
            <span>精编探索</span>
          </div>
          <h1>{question.title}</h1>
          <p>
            不急着给出结论。沿着树根、分支和年轮，一层层看清这个问题如何成立、
            如何产生分歧，又如何变化。
          </p>
          <div className="tree-hero-actions">
            <FavoriteButton
              questionSlug={question.slug}
              questionId={questionId}
              compact
            />
            <button
              type="button"
              className={bookmarked ? "tree-action is-active" : "tree-action"}
              onClick={() => toggleLocalAction("saved", !bookmarked)}
            >
              {bookmarked ? "已收藏" : "收藏"}
            </button>
            <button
              type="button"
              className={special ? "tree-action is-active" : "tree-action"}
              onClick={() => toggleLocalAction("special", !special)}
            >
              {special ? "特别关注中" : "特别关注"}
            </button>
            <Link
              className="tree-action"
              href={appendJourneyQuestion(
                "/timeline",
                questionText,
                questionId,
              )}
            >
              观点时光机
            </Link>
          </div>
        </div>
        <div className="tree-hero-stats">
          <span>
            <strong>{layers.length}</strong> 个探索层级
          </span>
          <span>
            <strong>{viewpoints.length}</strong> 个策展观点
          </span>
          <span>
            <strong>{sources.length}</strong> 条真实来源
          </span>
        </div>
      </header>

      <div className="tree-workspace">
        <aside className="tree-sidebar">
          <span className="cosmic-overline">EXPLORATION PATH</span>
          <div className="tree-layer-list">
            {layers.map((layer, index) => {
              const locked = index > maxUnlocked;
              return (
                <button
                  className={`${index === active ? "is-active " : ""}${
                    locked ? "is-locked" : ""
                  }`}
                  type="button"
                  key={layer.id}
                  onClick={() => openLayer(index)}
                  disabled={locked}
                >
                  <i>{String(index + 1).padStart(2, "0")}</i>
                  <span>{layer.label}</span>
                  <b>{locked ? "锁定" : index === active ? "正在探索" : "已解锁"}</b>
                </button>
              );
            })}
          </div>
        </aside>

        <section className="tree-main">
          <div className="tree-visual">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              {treeEdges.map(([from, to]) => (
                <line
                  key={`${from}-${to}`}
                  x1={treeNodes[from].x}
                  y1={treeNodes[from].y}
                  x2={treeNodes[to].x}
                  y2={treeNodes[to].y}
                  className={
                    Math.max(from, to) <= maxUnlocked ? "is-unlocked" : ""
                  }
                />
              ))}
            </svg>
            {layers.map((layer, index) => {
              const node = treeNodes[index];
              const locked = index > maxUnlocked;
              return (
                <button
                  className={`tree-node ${index === active ? "is-active" : ""} ${
                    locked ? "is-locked" : ""
                  }`}
                  type="button"
                  key={layer.id}
                  style={
                    {
                      "--tree-x": `${node.x}%`,
                      "--tree-y": `${node.y}%`,
                    } as CSSProperties
                  }
                  onClick={() => openLayer(index)}
                  disabled={locked}
                  aria-label={locked ? `${layer.label}尚未解锁` : layer.label}
                >
                  <i>{String(index + 1).padStart(2, "0")}</i>
                  <span>{layer.label}</span>
                </button>
              );
            })}
            <span className="tree-root-glow" aria-hidden="true" />
          </div>

          <article className="tree-detail" key={currentLayer.id}>
            <div className="tree-detail-head">
              <span>{currentLayer.kicker}</span>
              <h2>{currentLayer.title}</h2>
            </div>

            {currentLayer.id === "surface" && (
              <div className="tree-surface">
                <p className="tree-dropcap">
                  “AI 会取代教师吗”表面上在问一个职业是否消失，实际把教师的工作、
                  关系、判断与责任压缩成了一个词：教师。
                </p>
                <p>
                  只有先拆开这些部分，才可能判断哪些工作会变化、哪些关系难以替代，
                  以及变化最终由谁承担。
                </p>
                <div className="tree-question-coordinate">
                  <span>可自动化程度</span>
                  <span>关系与责任强度</span>
                  <span>学习者成熟度</span>
                  <span>制度与资源条件</span>
                </div>
              </div>
            )}

            {currentLayer.id === "concepts" && (
              <div className="tree-concepts">
                {concepts.map((concept, index) => (
                  <div key={concept.term}>
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <h3>{concept.term}</h3>
                    <p>{concept.text}</p>
                  </div>
                ))}
              </div>
            )}

            {currentLayer.id === "disagreement" && (
              <div className="tree-view-list">
                {viewpoints.map((viewpoint) => (
                  <div className={`tree-view tone-${viewpoint.tone}`} key={viewpoint.id}>
                    <div className="tree-view-topline">
                      <span className={`stance-tag ${stanceMeta[viewpoint.stance].className}`}>
                        {stanceMeta[viewpoint.stance].label}
                      </span>
                      <ViewpointFavoriteButton
                        question={questionTitle}
                        questionId={questionId}
                        viewpointId={viewpoint.id}
                        title={viewpoint.title}
                        compact
                      />
                    </div>
                    <h3>{viewpoint.title}</h3>
                    <p>{viewpoint.claim}</p>
                    <small>{viewpoint.conditions}</small>
                    <SourceLinks viewId={viewpoint.id} />
                  </div>
                ))}
                <Link
                  className="tree-compare-link"
                  href={appendJourneyQuestion(
                    "/exhibition/ai-teacher",
                    questionText,
                    questionId,
                  )}
                >
                  打开完整观点关系图与对撞
                  <span>↗</span>
                </Link>
              </div>
            )}

            {currentLayer.id === "history" && (
              <div className="tree-era-list">
                {eras.map((era, index) => (
                  <div key={era.era}>
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <h3>{era.era}</h3>
                    <strong>{era.claim}</strong>
                    <p>{era.shift}</p>
                  </div>
                ))}
                <p className="tree-data-note">
                  这一层当前是策展概括。正式版本会为每个时代节点补充具体事件、时间和来源。
                </p>
              </div>
            )}

            {currentLayer.id === "turning" && (
              <div className="tree-turning">
                <div>
                  <span>能力边界</span>
                  <h3>生成式 AI 开始参与知识表达</h3>
                  <p>从给答案扩展到生成解释、练习和教学设计，让“知识传递”不再天然等于教师。</p>
                </div>
                <div>
                  <span>使用门槛</span>
                  <h3>学生比教师更早把 AI 带进学习</h3>
                  <p>工具进入日常后，如何校验、何时依赖、怎样保留思考过程成为新的教学问题。</p>
                </div>
                <div>
                  <span>责任要求</span>
                  <h3>讨论从效率转向责任</h3>
                  <p>当模型参与评价与判断，教师是否具备解释、纠偏和承担后果的能力变得关键。</p>
                </div>
              </div>
            )}

            {currentLayer.id === "today" && (
              <div className="tree-today-list">
                {sources.map((source, index) => (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    key={source.id}
                  >
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <div>
                      <strong>{source.title}</strong>
                      <small>{source.author} · {source.publishedAt}</small>
                      <p>{source.excerpt}</p>
                    </div>
                  </a>
                ))}
              </div>
            )}

            {currentLayer.id === "root" && (
              <div className="tree-root-tension">
                <div>
                  <span>一边</span>
                  <h3>知识传递可以被技术重新组织</h3>
                  <p>当解释、练习与反馈越来越便宜，教师不再需要成为知识唯一入口。</p>
                </div>
                <i />
                <div>
                  <span>另一边</span>
                  <h3>教育仍然依赖关系与责任</h3>
                  <p>人的成长需要被看见、被约束和被负责，这些不能只靠生成能力完成。</p>
                </div>
                <p className="tree-root-question">
                  真正的问题是：哪些教育责任可以交给工具，哪些必须由人承担？
                </p>
              </div>
            )}

            {currentLayer.id === "judgment" && (
              <div className="tree-judgment">
                <p>
                  你不需要选择“会”或“不会”。可以写下你认可的边界、仍然怀疑的地方，
                  以及什么证据会改变你的判断。
                </p>
                <label htmlFor="personal-judgment">我的判断</label>
                <textarea
                  id="personal-judgment"
                  value={judgment}
                  onChange={(event) => setJudgment(event.target.value)}
                  placeholder="我认为 AI 会改变……但不会替代……因为……如果出现……我会重新考虑。"
                />
                <div>
                  <button type="button" onClick={saveJudgment}>
                    {saved ? "已保存到我的主页" : "保存我的判断"}
                  </button>
                  <span>只保存在当前匿名探索者空间</span>
                </div>
              </div>
            )}

            <footer className="tree-detail-footer">
              <span>
                {active + 1} / {layers.length} · {currentLayer.label}
              </span>
              {active < layers.length - 1 && (
                <button type="button" onClick={continueDeeper}>
                  继续深入
                  <svg viewBox="0 0 18 18" aria-hidden="true">
                    <path d="M3 9h12M10 4l5 5-5 5" />
                  </svg>
                </button>
              )}
            </footer>
          </article>
        </section>
      </div>
    </div>
  );
}
