"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DimensionId,
  dimensionMeta,
  getComparisonSummary,
  getSourcesFor,
  getViewpoint,
  getViewsForDimension,
  question,
  stanceMeta,
  viewEdges,
  viewpoints,
} from "@/lib/question-data";
import { ViewpointFavoriteButton } from "./viewpoint-favorite-button";

const dimensions: DimensionId[] = [
  "all",
  "work",
  "relationship",
  "learning",
  "equity",
];

const relationClass: Record<string, string> = {
  supports: "edge-supports",
  challenges: "edge-challenges",
  supplements: "edge-supplements",
  condition_difference: "edge-condition",
  scenario_difference: "edge-scenario",
};

function SourceLinks({ viewId }: { viewId: string }) {
  const viewpoint = getViewpoint(viewId);

  if (!viewpoint) {
    return null;
  }

  return (
    <div className="source-links">
      {getSourcesFor(viewpoint).map((source, index) => (
        <a
          href={source.url}
          target="_blank"
          rel="noreferrer"
          key={source.id}
          title={`${source.author}：${source.excerpt}\n\n${source.note}`}
        >
          <span className="source-index">S{index + 1}</span>
          <span>{source.title}</span>
          <span className="source-author">{source.author}</span>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M6 3h7v7M13 3 5 11M11.5 9.5V13h-9V4h3.5" />
          </svg>
        </a>
      ))}
    </div>
  );
}

function ViewpointCard({
  viewpointId,
  selected,
  compareSelected,
  onSelect,
  onToggleCompare,
  question,
  questionId,
}: {
  viewpointId: string;
  selected: boolean;
  compareSelected: boolean;
  onSelect: () => void;
  onToggleCompare: () => void;
  question: string;
  questionId: string;
}) {
  const viewpoint = getViewpoint(viewpointId);

  if (!viewpoint) {
    return null;
  }

  const stance = stanceMeta[viewpoint.stance];

  return (
    <article
      className={`viewpoint-card tone-${viewpoint.tone} ${
        selected ? "is-selected" : ""
      } ${compareSelected ? "is-compared" : ""}`}
    >
      <div className="viewpoint-topline">
        <span className={`stance-tag ${stance.className}`}>{stance.label}</span>
        <span className="view-index">
          VIEW {String(viewpoints.indexOf(viewpoint) + 1).padStart(2, "0")}
        </span>
        <ViewpointFavoriteButton
          question={question}
          questionId={questionId}
          viewpointId={viewpoint.id}
          title={viewpoint.title}
          compact
          appearance="light"
        />
        <button
          className={
            compareSelected ? "compare-toggle is-active" : "compare-toggle"
          }
          type="button"
          aria-pressed={compareSelected}
          onClick={onToggleCompare}
        >
          <span aria-hidden="true">{compareSelected ? "✓" : "+"}</span>
          {compareSelected ? "已加入对比" : "加入对比"}
        </button>
      </div>

      <button className="view-card-main" type="button" onClick={onSelect}>
        <h3>{viewpoint.title}</h3>
        <p className="view-claim">{viewpoint.claim}</p>
        <span className="view-boundary">
          <span>适用边界</span>
          {viewpoint.conditions}
        </span>
      </button>

      <div className="viewpoint-footer">
        <SourceLinks viewId={viewpoint.id} />
        <button
          className="view-graph-link"
          type="button"
          onClick={onSelect}
          aria-label={`在关系图中定位：${viewpoint.shortTitle}`}
        >
          定位关系图
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="9" r="2.4" />
            <path d="M9 1.8v3M9 13.2v3M1.8 9h3M13.2 9h3" />
          </svg>
        </button>
      </div>
    </article>
  );
}

function Constellation({
  selectedId,
  onSelect,
  question,
  questionId,
}: {
  selectedId: string;
  onSelect: (id: string) => void;
  question: string;
  questionId: string;
}) {
  const selected = getViewpoint(selectedId) ?? viewpoints[2];

  return (
    <div className="constellation-shell">
      <div className="constellation-heading">
        <div>
          <span className="section-kicker">RELATION MAP</span>
          <h2>观点关系图</h2>
        </div>
        <span className="live-map-pill">
          <i />
          可交互
        </span>
      </div>

      <div className="graph-stage">
        <svg
          className="constellation"
          viewBox="0 0 760 560"
          role="img"
          aria-label="六个观点之间的关系图，节点可点击"
        >
          <defs>
            <pattern
              id="graphDots"
              width="28"
              height="28"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="1" cy="1" r="1" className="graph-dot" />
            </pattern>
            <filter id="softGlow" x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="9" />
            </filter>
          </defs>

          <rect width="760" height="560" fill="url(#graphDots)" />

          <g className="graph-edges" aria-hidden="true">
            {viewEdges.map((edge) => {
              const from = getViewpoint(edge.from);
              const to = getViewpoint(edge.to);

              if (!from || !to) {
                return null;
              }

              const active =
                selectedId === edge.from || selectedId === edge.to;

              return (
                <line
                  key={edge.id}
                  className={`graph-edge ${
                    relationClass[edge.relation]
                  } ${active ? "is-active" : ""}`}
                  x1={from.position.x}
                  y1={from.position.y}
                  x2={to.position.x}
                  y2={to.position.y}
                />
              );
            })}
          </g>

          <g className="graph-nodes">
            {viewpoints.map((viewpoint, index) => {
              const selectedNode = viewpoint.id === selectedId;

              return (
                <g
                  className={`graph-node tone-${viewpoint.tone} ${
                    selectedNode ? "is-selected" : ""
                  }`}
                  key={viewpoint.id}
                  transform={`translate(${viewpoint.position.x} ${viewpoint.position.y})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`查看观点：${viewpoint.shortTitle}`}
                  onClick={() => onSelect(viewpoint.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(viewpoint.id);
                    }
                  }}
                >
                  {selectedNode && (
                    <circle
                      className="node-glow"
                      r="45"
                      filter="url(#softGlow)"
                    />
                  )}
                  <circle
                    className="node-ring"
                    r={selectedNode ? "34" : "28"}
                  />
                  <circle
                    className="node-core"
                    r={selectedNode ? "28" : "22"}
                  />
                  <text className="node-number" textAnchor="middle" y="5">
                    {String(index + 1).padStart(2, "0")}
                  </text>
                  <text className="node-label" textAnchor="middle" y="54">
                    {viewpoint.shortTitle}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        <div className="graph-legend" aria-label="关系图例">
          <span className="legend-supports">支持</span>
          <span className="legend-challenges">质疑</span>
          <span className="legend-supplements">补充</span>
          <span className="legend-condition">前提不同</span>
          <span className="legend-scenario">场景不同</span>
        </div>
      </div>

      <div className="selected-view-panel">
        <div className="selected-view-label">
          <span>当前展签</span>
          <span className={`stance-tag ${stanceMeta[selected.stance].className}`}>
            {stanceMeta[selected.stance].label}
          </span>
          <ViewpointFavoriteButton
            question={question}
            questionId={questionId}
            viewpointId={selected.id}
            title={selected.title}
            compact
            appearance="light"
          />
        </div>
        <h3>{selected.title}</h3>
        <p>{selected.claim}</p>
        <div className="selected-view-meta">
          <span>{selected.conditions}</span>
          <SourceLinks viewId={selected.id} />
        </div>
      </div>

      <p className="graph-note">
        连线表达的是观点之间的论证关系，不代表平台统计或立场投票。
      </p>
    </div>
  );
}

function CompareDialog({
  firstId,
  secondId,
  onClose,
  question,
  questionId,
}: {
  firstId: string;
  secondId: string;
  onClose: () => void;
  question: string;
  questionId: string;
}) {
  const first = getViewpoint(firstId);
  const second = getViewpoint(secondId);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  if (!first || !second) {
    return null;
  }

  const summary = getComparisonSummary(first, second);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) {
          onClose();
        }
      }}
    >
      <section
        className="compare-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="compare-title"
      >
        <div className="dialog-topbar">
          <div>
            <span className="section-kicker">VIEWPOINT COLLISION</span>
            <h2 id="compare-title">观点对撞</h2>
          </div>
          <button
            className="dialog-close"
            type="button"
            onClick={onClose}
            aria-label="关闭观点对比"
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m5 5 10 10M15 5 5 15" />
            </svg>
          </button>
        </div>

        <div className="compare-grid">
          {[first, second].map((viewpoint, index) => (
            <article
              className={`compare-column tone-${viewpoint.tone}`}
              key={viewpoint.id}
            >
              <div className="compare-number">
                <span>观点 {index === 0 ? "A" : "B"}</span>
                <div className="compare-number-meta">
                  <span className={`stance-tag ${stanceMeta[viewpoint.stance].className}`}>
                    {stanceMeta[viewpoint.stance].label}
                  </span>
                  <ViewpointFavoriteButton
                    question={question}
                    questionId={questionId}
                    viewpointId={viewpoint.id}
                    title={viewpoint.title}
                    compact
                    appearance="light"
                  />
                </div>
              </div>
              <h3>{viewpoint.title}</h3>

              <div className="compare-field">
                <span>核心主张</span>
                <p>{viewpoint.claim}</p>
              </div>
              <div className="compare-field">
                <span>主要依据</span>
                <p>{viewpoint.reason}</p>
              </div>
              <div className="compare-field">
                <span>适用条件</span>
                <p>{viewpoint.conditions}</p>
              </div>
              <div className="compare-field">
                <span>它提醒我们</span>
                <p>{viewpoint.boundary}</p>
              </div>
              <SourceLinks viewId={viewpoint.id} />
            </article>
          ))}
        </div>

        <div className="comparison-summary">
          <span className="section-kicker">WHERE THE REAL DEBATE IS</span>
          <div className="summary-grid">
            <div>
              <h3>共同承认</h3>
              <p>{summary.commonGround}</p>
            </div>
            <div>
              <h3>真正的分歧</h3>
              <p>{summary.divergence}</p>
            </div>
          </div>
          <p className="ai-disclosure">
            AI 归纳 · 策展内容。每条观点已绑定真实知乎回答，摘要与原回答分开标注，可点击回到原文核对。
          </p>
        </div>
      </section>
    </div>
  );
}

export function ExhibitionExperience({
  questionText = question.title,
  questionId,
}: {
  questionText?: string;
  questionId: string;
}) {
  const [dimension, setDimension] = useState<DimensionId>("all");
  const [selectedId, setSelectedId] = useState("conditions");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareMessage, setCompareMessage] = useState("");

  const visibleViews = useMemo(
    () => getViewsForDimension(dimension),
    [dimension],
  );

  function toggleCompare(id: string) {
    if (compareIds.includes(id)) {
      setCompareIds(compareIds.filter((item) => item !== id));
      setCompareMessage("");
      return;
    }

    if (compareIds.length >= 2) {
      setCompareMessage("一次比较两个观点。请先移除一个，再加入新的观点。");
      return;
    }

    setCompareIds([...compareIds, id]);
    setCompareMessage("");
  }

  function selectView(id: string) {
    setSelectedId(id);

    if (window.matchMedia("(max-width: 1050px)").matches) {
      document
        .getElementById("relation-map")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <>
      <div className="exhibition-toolbar">
        <div className="dimension-tabs" role="tablist" aria-label="按讨论维度筛选">
          {dimensions.map((item) => (
            <button
              className={dimension === item ? "dimension-tab is-active" : "dimension-tab"}
              type="button"
              role="tab"
              aria-selected={dimension === item}
              key={item}
              onClick={() => setDimension(item)}
            >
              {dimensionMeta[item].label}
              <span>
                {item === "all"
                  ? viewpoints.length
                  : getViewsForDimension(item).length}
              </span>
            </button>
          ))}
        </div>
        <p className="dimension-description">
          {dimensionMeta[dimension].description}
        </p>
      </div>

      <div className="exhibition-workspace">
        <section className="viewpoints-column" aria-labelledby="views-title">
          <div className="column-heading">
            <div>
              <span className="section-kicker">EXHIBIT LABELS</span>
              <h2 id="views-title">不同答案，各自站在哪里</h2>
            </div>
            <span className="view-count">
              {String(visibleViews.length).padStart(2, "0")} 个展签
            </span>
          </div>

          <div className="viewpoint-list">
            {visibleViews.map((viewpoint) => (
              <ViewpointCard
                key={viewpoint.id}
                viewpointId={viewpoint.id}
                selected={selectedId === viewpoint.id}
                compareSelected={compareIds.includes(viewpoint.id)}
                onSelect={() => selectView(viewpoint.id)}
                onToggleCompare={() => toggleCompare(viewpoint.id)}
                question={questionText}
                questionId={questionId}
              />
            ))}
          </div>
        </section>

        <aside className="map-column" id="relation-map">
          <Constellation
            selectedId={selectedId}
            onSelect={setSelectedId}
            question={questionText}
            questionId={questionId}
          />
        </aside>
      </div>

      <div className="compare-tray" aria-live="polite">
        <div className="compare-tray-copy">
          <span className="compare-tray-label">观点对撞台</span>
          {compareIds.length === 0 && (
            <p>从上方任意两张展签加入对比，看看真正分歧在哪里。</p>
          )}
          {compareIds.length > 0 && (
            <div className="compare-chips">
              {compareIds.map((id, index) => {
                const viewpoint = getViewpoint(id);
                return (
                  <span key={id}>
                    <i>{index === 0 ? "A" : "B"}</i>
                    {viewpoint?.shortTitle}
                    <button
                      type="button"
                      onClick={() => toggleCompare(id)}
                      aria-label={`移除 ${viewpoint?.shortTitle}`}
                    >
                      ×
                    </button>
                  </span>
                );
              })}
              {compareIds.length === 1 && <em>还需选择一个观点</em>}
            </div>
          )}
        </div>
        <button
          className="compare-primary"
          type="button"
          disabled={compareIds.length !== 2}
          onClick={() => setCompareOpen(true)}
        >
          开始对撞
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M4 10h11M11 6l4 4-4 4" />
          </svg>
        </button>
      </div>

      {compareMessage && (
        <div className="compare-toast" role="status">
          {compareMessage}
        </div>
      )}

      {compareOpen && compareIds.length === 2 && (
        <CompareDialog
          firstId={compareIds[0]}
          secondId={compareIds[1]}
          onClose={() => setCompareOpen(false)}
          question={questionText}
          questionId={questionId}
        />
      )}
    </>
  );
}
