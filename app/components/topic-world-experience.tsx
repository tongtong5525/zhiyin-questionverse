"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import type { Topic } from "@/lib/topic-data";
import { CosmicStarfield } from "./cosmic-starfield";

const TOPIC_ORDER = [
  "science-world",
  "education-growth",
  "culture-entertainment",
  "society-relationship",
  "life-consumption",
  "tech-career",
] as const;
const PLANETS_PER_TOPIC = 12;
const PLANET_POOL = [
  "nebula-shard",
  "pearl-gold-rings",
  "glacial-swirl",
  "opal-rings",
  "amethyst-cloud",
  "earth-gold-rings",
  "violet-rings",
  "aqua-turquoise",
  "rose-aurora-rings",
  "jupiter-bands",
  "blue-rose-cloud",
  "azure-rings",
  "blush-cloud",
  "ember-crystal",
  "emerald-gold",
  "glacier-rings",
  "rose-quartz",
  "moonstone-rings",
  "amber-crater",
  "ice-mist",
  "pastel-rings",
  "copper-swirl",
  "jade-rings",
  "aurora-current",
  "ivory-halo",
  "peach-bands",
  "seafoam-cloud",
  "lavender-mist",
  "solar-molten",
  "rose-flare",
  "rust-moon",
  "earth-blue",
  "mars-dust",
  "banded-giant",
  "classic-saturn",
  "cream-world",
  "cyan-world",
  "cobalt-world",
  "mineral-bands",
  "molten-craters",
  "frost-cloud",
  "lilac-rings",
  "lavender-cloud",
  "deep-ocean",
] as const;

const TOPIC_PLANETS: Record<
  string,
  { hub: string; nodes: readonly string[] }
> = Object.fromEntries(
  TOPIC_ORDER.map((slug, topicIndex) => {
    const selected = Array.from(
      { length: PLANETS_PER_TOPIC + 1 },
      (_, slot) =>
        PLANET_POOL[
          (slot * TOPIC_ORDER.length + topicIndex) % PLANET_POOL.length
        ],
    );
    const hub = selected[PLANETS_PER_TOPIC];
    const nodes = selected.slice(0, PLANETS_PER_TOPIC);
    return [slug, { hub, nodes }];
  }),
);

const DEFAULT_PLANETS = TOPIC_PLANETS[TOPIC_ORDER[0]];

const explorationLayers = [
  {
    number: "01",
    title: "问题初见",
    text: "先确认问题真正问的是什么，以及它涉及哪些条件。",
  },
  {
    number: "02",
    title: "观点与来源",
    text: "把不同回答放回作者、时间和原文中，避免只留下一个立场标签。",
  },
  {
    number: "03",
    title: "时间变化",
    text: "观察讨论重心如何随技术、行业和社会环境变化。",
  },
  {
    number: "04",
    title: "形成判断",
    text: "最后留下自己的条件与边界，而不是复制一句标准答案。",
  },
] as const;

export function TopicWorldExperience({ topic }: { topic: Topic }) {
  const [selectedId, setSelectedId] = useState(topic.questions[0]?.id ?? "");
  const selectedIndex = Math.max(
    0,
    topic.questions.findIndex((question) => question.id === selectedId),
  );
  const selectedQuestion = topic.questions[selectedIndex] ?? topic.questions[0];
  const positions = useMemo(
    () => {
      const outerCount = Math.min(8, topic.questions.length);
      const innerCount = Math.max(0, topic.questions.length - outerCount);

      return topic.questions.map((_, index) => {
        if (index < outerCount) {
          const angle =
            -Math.PI / 2 +
            (index / Math.max(1, outerCount)) * Math.PI * 2;
          return {
            x: 50 + Math.cos(angle) * 39,
            y: 50 + Math.sin(angle) * 36,
            ring: "outer",
          };
        }

        const angle =
          -Math.PI / 4 +
          ((index - outerCount) / Math.max(1, innerCount)) * Math.PI * 2;
        return {
          x: 50 + Math.cos(angle) * 32,
          y: 50 + Math.sin(angle) * 29,
          ring: "inner",
        };
      });
    },
    [topic.questions],
  );
  const planetSet = TOPIC_PLANETS[topic.slug] ?? DEFAULT_PLANETS;

  return (
    <main
      className="topic-world-page"
      id="top"
      style={
        {
          "--topic-accent": topic.accent,
        } as CSSProperties
      }
    >
      <CosmicStarfield />
      <section className="topic-world-hero">
        <div className="topic-world-shell wrap topic-world-hero-grid">
          <div className="topic-world-copy">
            <div className="topic-world-kicker">
              <span>THEME {topic.number}</span>
              <i />
              <span>{topic.english}</span>
            </div>
            <h1>{topic.title}</h1>
            <p className="topic-world-prompt">{topic.prompt}</p>
          </div>

          <div className="topic-world-instrument" aria-hidden="true">
            <div className="topic-instrument-ring ring-one" />
            <div className="topic-instrument-ring ring-two" />
            <div className="topic-instrument-ring ring-three" />
            <div className="topic-instrument-core">
              <div className="topic-instrument-planet">
                <Image
                  src={`/celestial/planets/${planetSet.hub}.webp`}
                  alt=""
                  fill
                  sizes="(max-width: 620px) 145px, 230px"
                />
              </div>
              <span>{topic.number}</span>
              <strong>{topic.title}</strong>
              <small>{topic.questions.length} QUESTIONS</small>
            </div>
            {topic.questions.map((question, index) => {
              const angle =
                -Math.PI / 2 +
                (index / Math.max(1, topic.questions.length)) * Math.PI * 2;
              return (
                <span
                  className="topic-instrument-node"
                  style={{
                    left: `${50 + Math.cos(angle) * 42}%`,
                    top: `${50 + Math.sin(angle) * 42}%`,
                  }}
                  key={question.id}
                >
                  <i />
                </span>
              );
            })}
          </div>
        </div>
      </section>

      <section className="topic-world-map-section" id="topic-questions">
        <div className="topic-world-shell wrap">
          <header className="topic-world-section-head">
            <div>
              <span>QUESTION CONSTELLATION</span>
              <h2>问题星图</h2>
            </div>
            <p>
              选择一颗问题星球，查看探索角度与真实来源入口。
            </p>
          </header>

          <div className="topic-map-workspace">
            <div className="topic-question-map">
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="34" />
                <circle cx="50" cy="50" r="20" />
                {positions.map((position, index) => (
                  <path
                    key={topic.questions[index].title}
                    d={`M 50 50 Q ${50 + (position.x - 50) * 0.34} ${
                      50 + (position.y - 50) * 0.16
                    } ${position.x} ${position.y}`}
                    className={selectedIndex === index ? "is-active" : ""}
                  />
                ))}
              </svg>
              <div className="topic-map-hub">
                <div className="topic-map-hub-planet">
                  <Image
                    src={`/celestial/planets/${planetSet.hub}.webp`}
                    alt=""
                    fill
                    sizes="(max-width: 620px) 210px, (max-width: 1100px) 280px, 340px"
                  />
                </div>
                <div className="topic-map-hub-label">
                  <span>{topic.number}</span>
                  <strong>{topic.title}</strong>
                </div>
              </div>
              {topic.questions.map((question, index) => {
                const position = positions[index];
                const planet =
                  planetSet.nodes[index % planetSet.nodes.length] ??
                  DEFAULT_PLANETS.nodes[0];
                return (
                  <button
                    type="button"
                    className={`topic-map-node ${
                      selectedIndex === index ? "is-active" : ""
                    } is-${position.ring}`}
                    style={{
                      left: `${position.x}%`,
                      top: `${position.y}%`,
                    }}
                    onClick={() => setSelectedId(question.id)}
                    aria-pressed={selectedIndex === index}
                    aria-label={`${String(index + 1).padStart(2, "0")} ${question.title}`}
                    title={question.title}
                    key={question.id}
                  >
                    <span className="topic-map-node-planet">
                      <Image
                        src={`/celestial/planets/${planet}.webp`}
                        alt=""
                        fill
                        sizes="72px"
                      />
                    </span>
                    <span className="topic-map-node-number">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </button>
                );
              })}
            </div>

            <aside className="topic-focus-panel" aria-live="polite">
              <div className="topic-focus-meta">
                <span>{selectedQuestion.status}</span>
                <b>
                  {String(selectedIndex + 1).padStart(2, "0")} /{" "}
                  {String(topic.questions.length).padStart(2, "0")}
                </b>
              </div>
              <h3>{selectedQuestion.title}</h3>
              <div className="topic-focus-category">
                <span>{topic.title}</span>
                <i />
                <span>{selectedQuestion.category}</span>
              </div>
              <p>{selectedQuestion.description}</p>
              <div className="topic-tag-list" aria-label="话题标签">
                {selectedQuestion.tags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
              <div className="topic-focus-angles">
                <small>可以怎样展开</small>
                <ol>
                  {selectedQuestion.explorationAngles.map((angle) => (
                    <li key={angle}>{angle}</li>
                  ))}
                </ol>
              </div>
              <Link className="topic-focus-primary" href={selectedQuestion.href}>
                {selectedQuestion.status === "精编探索树"
                  ? "进入精编探索"
                  : "查看真实来源"}
                <span aria-hidden="true">→</span>
              </Link>
            </aside>
          </div>
        </div>
      </section>

      <section className="topic-world-layers-section">
        <div className="topic-world-shell wrap">
          <header className="topic-world-section-head">
            <div>
              <span>FOUR EXPLORATION LAYERS</span>
              <h2>进入以后会看到什么</h2>
            </div>
          </header>

          <div className="topic-layer-track">
            {explorationLayers.map((layer) => (
              <article key={layer.number}>
                <span>{layer.number}</span>
                <i />
                <h3>{layer.title}</h3>
                <p>{layer.text}</p>
              </article>
            ))}
          </div>

          <div className="topic-layer-note">
            <span>当前选择</span>
            <strong>{selectedQuestion.title}</strong>
            <Link href={selectedQuestion.href}>打开当前问题</Link>
          </div>
        </div>
      </section>

      <section className="topic-world-index-section">
        <div className="topic-world-shell wrap">
          <header className="topic-world-section-head">
            <div>
              <span>ALL QUESTIONS IN THIS WORLD</span>
              <h2>本主题的全部问题</h2>
            </div>
            <p>
              来源探索会先展示真实回答，再进入六阶段问题结构。
            </p>
          </header>

          <div className="topic-world-question-index">
            {topic.questions.map((question, index) => (
              <Link href={question.href} key={question.id}>
                <span className="topic-world-index-marker">
                  <span className="topic-world-index-planet">
                    <Image
                      src={`/celestial/planets/${
                        planetSet.nodes[index % planetSet.nodes.length] ??
                        DEFAULT_PLANETS.nodes[0]
                      }.webp`}
                      alt=""
                      fill
                      sizes="64px"
                    />
                  </span>
                  <span className="topic-world-index-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </span>
                <span className="topic-world-index-copy">
                  <small>
                    {question.status}
                    <i />
                    {question.kind}
                    <i />
                    {question.category}
                  </small>
                  <strong>{question.title}</strong>
                  <span>{question.description}</span>
                  <span className="topic-index-tags">
                    {question.tags.map((tag) => (
                      <b key={tag}>{tag}</b>
                    ))}
                  </span>
                </span>
                <span className="topic-world-index-enter">
                  打开
                  <i aria-hidden="true">↗</i>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="topic-world-close">
        <div className="topic-world-shell wrap topic-world-close-inner">
          <div>
            <span>CONTINUE FROM HERE</span>
            <h2>选一个问题，看看不同答案从哪里来。</h2>
          </div>
          <div className="topic-world-close-actions">
            <Link href={selectedQuestion.href}>进入当前问题</Link>
            <Link href="/">返回任意门大厅</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
