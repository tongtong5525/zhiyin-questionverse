"use client";

import Link from "next/link";
import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ExplorationVisit } from "@/lib/exploration-client";
import {
  buildActualTree,
  type TreeDomain,
  type TreeTopic,
  sampleTreeDomains,
} from "@/lib/knowledge-tree-data";

const stageMeta = [
  {
    name: "初始种子",
    line: "所有伟大的探索，都始于一颗好奇的种子。",
    prompt: "推开第一扇门，让你的知识之树开始生长。",
    next: 1,
  },
  {
    name: "初次发芽",
    line: "好奇心，已经开始生根发芽。",
    prompt: "距离枝干生长，还需要探索更多问题。",
    next: 4,
  },
  {
    name: "枝干生长",
    line: "每一次深入，都让知识的世界更加辽阔。",
    prompt: "继续深入不同领域，让树冠逐渐展开。",
    next: 9,
  },
  {
    name: "星际巨树",
    line: "你的每一次探索，都成为了这片知识宇宙的一部分。",
    prompt: "知识树已经展开，继续让它长出新的枝叶。",
    next: null,
  },
] as const;

function actualStageForCount(count: number) {
  if (count === 0) return 0;
  if (count < 4) return 1;
  if (count < 9) return 2;
  return 3;
}

function visibleDomains(domains: TreeDomain[], stage: number) {
  if (stage === 0) return [];
  const domainCount = stage === 1 ? 2 : stage === 2 ? 5 : domains.length;
  const topicCount = stage === 1 ? 1 : stage === 2 ? 2 : 99;
  return domains.slice(0, domainCount).map((domain) => ({
    ...domain,
    topics: domain.topics.slice(0, topicCount),
  }));
}

function branchFor(domain: TreeDomain) {
  const startY =
    domain.id === "nature" || domain.id === "thought" ? 438 : 515;
  const controlX = (500 + domain.x) / 2 + (domain.x > 500 ? -28 : 28);
  const controlY = (startY + domain.y) / 2 - 35;
  return `M 500 ${startY} C ${controlX} ${controlY}, ${domain.x + (domain.x > 500 ? -32 : 32)} ${domain.y + 30}, ${domain.x} ${domain.y}`;
}

function topicPosition(domain: TreeDomain, index: number, total: number) {
  const spread = Math.min(0.28, 0.82 / Math.max(total, 1));
  const angle = domain.angle + (index - (total - 1) / 2) * spread;
  const distance = 70 + (index % 2) * 22;
  return {
    x: domain.x + Math.cos(angle) * distance,
    y: domain.y + Math.sin(angle) * distance,
    angle,
  };
}

function Leaf({
  x,
  y,
  angle,
  color,
  index,
  onSelect,
}: {
  x: number;
  y: number;
  angle: number;
  color: string;
  index: number;
  onSelect: () => void;
}) {
  const rotation = (angle * 180) / Math.PI + 90 + (index % 2 ? 22 : -22);
  const size = 0.72 + (index % 3) * 0.08;
  return (
    <g
      className="knowledge-leaf"
      transform={`translate(${x} ${y}) rotate(${rotation}) scale(${size})`}
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
    >
      <path
        className="leaf-shape"
        d="M0 0 C -12 -9, -13 -24, 0 -34 C 13 -24, 12 -9, 0 0Z"
        fill={color}
      />
      <path className="leaf-vein" d="M0 -3 C -1 -11, 1 -20, 0 -29" />
    </g>
  );
}

function TreeScene({
  domains,
  stage,
  selectedId,
  expandedDomains,
  hoveredDomain,
  onHoverDomain,
  onToggleDomain,
  onSelectTopic,
}: {
  domains: TreeDomain[];
  stage: number;
  selectedId: string | null;
  expandedDomains: Set<TreeDomain["id"]>;
  hoveredDomain: TreeDomain["id"] | null;
  onHoverDomain: (id: TreeDomain["id"] | null) => void;
  onToggleDomain: (id: TreeDomain["id"]) => void;
  onSelectTopic: (topic: TreeTopic) => void;
}) {
  if (stage === 0) {
    return (
      <svg className="knowledge-tree-svg" viewBox="0 0 1000 720">
        <g className="seed-scene">
          <ellipse className="seed-halo" cx="500" cy="420" rx="95" ry="55" />
          <path
            className="seed-shape"
            d="M500 350 C 530 382, 542 418, 526 456 C 512 487, 488 487, 474 456 C 458 418, 470 382, 500 350Z"
          />
          <path
            className="seed-glint"
            d="M500 378 C 508 398, 511 419, 503 442"
          />
          <circle className="seed-star star-a" cx="378" cy="340" r="2.2" />
          <circle className="seed-star star-b" cx="653" cy="446" r="1.8" />
          <circle className="seed-star star-c" cx="573" cy="260" r="1.5" />
        </g>
      </svg>
    );
  }

  return (
    <svg className="knowledge-tree-svg" viewBox="0 0 1000 720">
      <defs>
        <radialGradient id="treeRootGlow">
          <stop offset="0" stopColor="#ddbd82" stopOpacity=".28" />
          <stop offset="1" stopColor="#ddbd82" stopOpacity="0" />
        </radialGradient>
        <filter id="treeGlow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        {domains.map((domain) => (
          <radialGradient id={`fruit-${domain.id}`} key={domain.id}>
            <stop offset="0" stopColor="#fffbea" />
            <stop offset=".35" stopColor={domain.pale} />
            <stop offset="1" stopColor={domain.color} stopOpacity=".35" />
          </radialGradient>
        ))}
      </defs>

      <ellipse className="tree-aura" cx="500" cy="590" rx="270" ry="105" fill="url(#treeRootGlow)" />
      <g className="tree-roots">
        <path pathLength="1" d="M500 610 C 450 650, 390 665, 315 706" />
        <path pathLength="1" d="M500 610 C 550 650, 610 665, 690 704" />
        <path pathLength="1" d="M500 615 C 465 665, 455 692, 470 720" />
        <path pathLength="1" d="M500 615 C 535 665, 545 692, 530 720" />
        <path pathLength="1" d="M500 625 C 410 676, 350 690, 250 720" />
        <path pathLength="1" d="M500 625 C 590 676, 650 690, 750 720" />
      </g>
      <path
        className="tree-trunk-path"
        pathLength="1"
        d="M500 646 C 478 579, 523 505, 500 425 C 486 372, 501 327, 500 292"
      />
      <path
        className="tree-trunk-light"
        d="M500 632 C 486 570, 518 508, 500 449"
      />

      {domains.map((domain) => {
        const expanded = expandedDomains.has(domain.id);
        return (
          <g
            className={`knowledge-branch ${expanded ? "is-expanded" : ""} ${
              hoveredDomain === domain.id ? "is-hovered" : ""
            }`}
            key={domain.id}
            style={{ "--branch-color": domain.color } as CSSProperties}
            onMouseEnter={() => onHoverDomain(domain.id)}
            onMouseLeave={() => onHoverDomain(null)}
          >
            <path
              className="main-branch"
              pathLength="1"
              d={branchFor(domain)}
            />
            <path
              className="main-branch-light"
              pathLength="1"
              d={branchFor(domain)}
            />
            <g
              className="branch-label"
              transform={`translate(${domain.x} ${domain.y - 22})`}
              role="button"
              tabIndex={0}
              onClick={() => onToggleDomain(domain.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onToggleDomain(domain.id);
                }
              }}
            >
              <rect x="-48" y="-17" width="96" height="28" rx="13" />
              <text textAnchor="middle" y="2">
                {domain.label}
              </text>
            </g>

            {expanded &&
              domain.topics.map((topic, topicIndex) => {
                const position = topicPosition(
                  domain,
                  topicIndex,
                  domain.topics.length,
                );
                const selected = selectedId === topic.id;
                const controlX = (domain.x + position.x) / 2;
                const controlY =
                  (domain.y + position.y) / 2 + (topicIndex % 2 ? -16 : 16);
                return (
                  <g className={`tree-topic ${selected ? "is-selected" : ""}`} key={topic.id}>
                    <path
                      className="topic-branch"
                      pathLength="1"
                      d={`M ${domain.x} ${domain.y} Q ${controlX} ${controlY}, ${position.x} ${position.y}`}
                    />
                    {Array.from({ length: topic.leafCount }).map((_, leafIndex) => {
                      const leafAngle =
                        position.angle + (leafIndex - 1) * 0.38 + 0.3;
                      const radius = 23 + (leafIndex % 2) * 9;
                      return (
                        <Leaf
                          key={leafIndex}
                          x={position.x + Math.cos(leafAngle) * radius}
                          y={position.y + Math.sin(leafAngle) * radius}
                          angle={leafAngle}
                          color={domain.color}
                          index={leafIndex}
                          onSelect={() => onSelectTopic(topic)}
                        />
                      );
                    })}
                    {topic.completed ? (
                      <g
                        className="tree-fruit"
                        transform={`translate(${position.x} ${position.y})`}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectTopic(topic)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onSelectTopic(topic);
                          }
                        }}
                      >
                        <circle r="13" fill={`url(#fruit-${domain.id})`} filter="url(#treeGlow)" />
                        <circle className="fruit-core" r="5" />
                      </g>
                    ) : (
                      <circle
                        className="topic-light"
                        cx={position.x}
                        cy={position.y}
                        r="4"
                        fill={domain.pale}
                        onClick={() => onSelectTopic(topic)}
                      />
                    )}
                  </g>
                );
              })}
          </g>
        );
      })}

      <g className="tree-dust">
        <circle cx="290" cy="185" r="1.8" />
        <circle cx="746" cy="170" r="2.3" />
        <circle cx="183" cy="383" r="1.5" />
        <circle cx="839" cy="330" r="1.7" />
        <circle cx="610" cy="96" r="1.4" />
      </g>
    </svg>
  );
}

export function KnowledgeTree({
  visits,
  completedIds,
  loading,
}: {
  visits: ExplorationVisit[];
  completedIds: string[];
  loading: boolean;
}) {
  const [mode, setMode] = useState<"preview" | "actual">("preview");
  const [previewStage, setPreviewStage] = useState(3);
  const [expandedDomains, setExpandedDomains] = useState(
    () => new Set(sampleTreeDomains.map((domain) => domain.id)),
  );
  const [hoveredDomain, setHoveredDomain] = useState<
    TreeDomain["id"] | null
  >(null);
  const [selectedTopic, setSelectedTopic] = useState<TreeTopic | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const actualDomains = useMemo(
    () => buildActualTree(visits, completedIds),
    [visits, completedIds],
  );
  const actualStage = actualStageForCount(visits.length);
  const stage = mode === "preview" ? previewStage : actualStage;
  const baseDomains =
    mode === "preview" ? sampleTreeDomains : actualDomains;
  const domains = useMemo(
    () => visibleDomains(baseDomains, stage),
    [baseDomains, stage],
  );
  const completedTopicCount = actualDomains.reduce(
    (sum, domain) =>
      sum + domain.topics.filter((topic) => topic.completed).length,
    0,
  );
  const currentMeta = stageMeta[stage];
  const remaining =
    currentMeta.next === null ? 0 : Math.max(0, currentMeta.next - visits.length);
  const uniqueDomains = actualDomains.length;

  useEffect(() => {
    const nextIds = new Set(domains.map((domain) => domain.id));
    const frame = window.requestAnimationFrame(() => {
      setExpandedDomains(nextIds);
      setSelectedTopic(null);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mode, previewStage, visits.length, domains]);

  function toggleDomain(id: TreeDomain["id"]) {
    setExpandedDomains((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    stageRef.current.style.setProperty(
      "--tree-px",
      ((event.clientX - rect.left) / rect.width - 0.5).toFixed(3),
    );
    stageRef.current.style.setProperty(
      "--tree-py",
      ((event.clientY - rect.top) / rect.height - 0.5).toFixed(3),
    );
    if (dragRef.current && dragRef.current.pointerId === event.pointerId) {
      setPan({
        x: dragRef.current.panX + event.clientX - dragRef.current.startX,
        y: dragRef.current.panY + event.clientY - dragRef.current.startY,
      });
    }
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (
      (event.target as Element).closest(
        "button, a, .branch-label, .knowledge-leaf, .tree-fruit",
      )
    ) {
      return;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  return (
    <section className={`knowledge-tree-experience is-stage-${stage}`}>
      <div className="knowledge-tree-heading">
        <div>
          <span className="cosmic-overline">YOUR LIVING KNOWLEDGE</span>
          <h2>我的探索树</h2>
          <p>每一次好奇，都是一次生长。</p>
        </div>
        <div className="tree-mode-toggle">
          <button
            type="button"
            className={mode === "preview" ? "is-active" : ""}
            onClick={() => setMode("preview")}
          >
            阶段预览
          </button>
          <button
            type="button"
            className={mode === "actual" ? "is-active" : ""}
            onClick={() => setMode("actual")}
          >
            我的真实树
          </button>
        </div>
      </div>

      <div className="knowledge-metrics">
        <span>
          <strong>{loading ? "—" : visits.length}</strong>
          已探索问题
        </span>
        <span>
          <strong>{loading ? "—" : uniqueDomains}</strong>
          知识领域
        </span>
        <span>
          <strong>{loading ? "—" : visits.reduce((sum) => sum + 2, 0)}</strong>
          阅读叶片
        </span>
        <span>
          <strong>{loading ? "—" : completedTopicCount}</strong>
          深入成果
        </span>
      </div>

      <div className="tree-stage-controls" aria-label="知识树成长阶段预览">
        {stageMeta.map((item, index) => (
          <button
            type="button"
            className={
              mode === "preview" && previewStage === index ? "is-active" : ""
            }
            key={item.name}
            onClick={() => {
              setMode("preview");
              setPreviewStage(index);
            }}
          >
            <span>0{index + 1}</span>
            <strong>{item.name}</strong>
          </button>
        ))}
      </div>

      <div className="knowledge-tree-layout">
        <div
          className="knowledge-tree-viewport"
          ref={stageRef}
          onPointerMove={handlePointerMove}
          onPointerDown={startDrag}
          onPointerUp={() => {
            dragRef.current = null;
          }}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
        >
          <div className="tree-zoom-controls">
            <button type="button" onClick={() => setZoom((z) => Math.min(1.7, z + 0.12))}>＋</button>
            <button type="button" onClick={() => setZoom((z) => Math.max(0.72, z - 0.12))}>−</button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
            >
              复位
            </button>
          </div>
          <div
            className="knowledge-tree-transform"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            }}
            key={`${mode}-${stage}-${visits.length}`}
          >
            <TreeScene
              domains={domains}
              stage={stage}
              selectedId={selectedTopic?.id ?? null}
              expandedDomains={expandedDomains}
              hoveredDomain={hoveredDomain}
              onHoverDomain={setHoveredDomain}
              onToggleDomain={toggleDomain}
              onSelectTopic={setSelectedTopic}
            />
          </div>

          {selectedTopic && (
            <div className="tree-topic-detail">
              <button type="button" onClick={() => setSelectedTopic(null)}>×</button>
              <span>{selectedTopic.completed ? "已完成深入探索" : "探索叶片"}</span>
              <h3>{selectedTopic.title}</h3>
              <p>
                {selectedTopic.completed
                  ? "这个问题已经形成一枚探索果实，可以回到完整问题世界继续追问。"
                  : "这个问题已经长出叶片，继续阅读观点和时间变化会让它进一步生长。"}
              </p>
              <Link href={selectedTopic.href}>回到问题 →</Link>
            </div>
          )}

          {stage === 0 && (
            <div className="seed-copy">
              <h3>所有伟大的探索，都始于一颗好奇的种子。</h3>
              <p>推开第一扇门，让你的知识之树开始生长。</p>
              <Link href="/">推开第一扇门</Link>
            </div>
          )}
        </div>

        <aside className="tree-growth-panel">
          <span className="cosmic-overline">GROWTH STAGE</span>
          <strong>{currentMeta.name}</strong>
          <p>{currentMeta.line}</p>
          <div className="tree-growth-progress">
            <span style={{ width: `${((stage + 1) / 4) * 100}%` }} />
          </div>
          <small>
            {mode === "preview"
              ? "正在预览完整成长阶段，不会写入个人数据。"
              : currentMeta.next === null
                ? currentMeta.prompt
                : `${currentMeta.prompt} 按当前记录还需探索 ${remaining} 个新问题。`}
          </small>
          <div className="tree-domain-legend">
            {domains.map((domain) => (
              <button
                type="button"
                key={domain.id}
                onMouseEnter={() => setHoveredDomain(domain.id)}
                onMouseLeave={() => setHoveredDomain(null)}
                onClick={() => {
                  toggleDomain(domain.id);
                }}
              >
                <i style={{ background: domain.color }} />
                {domain.label}
                <span>{domain.topics.length}</span>
              </button>
            ))}
          </div>
          <p className="tree-interaction-hint">
            拖动空白处可移动，使用按钮缩放。悬停或点击主枝查看领域，点击叶片和果实查看探索记录。
          </p>
        </aside>
      </div>
    </section>
  );
}
