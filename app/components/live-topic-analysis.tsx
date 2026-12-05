"use client";

import { useMemo, useState } from "react";
import type { LiveSourceItem } from "@/lib/live-search-types";

const stopWords = new Set([
  "什么",
  "为什么",
  "怎么",
  "如何",
  "问题",
  "一个",
  "这个",
  "可以",
  "没有",
  "不是",
  "就是",
  "因为",
  "所以",
  "我们",
  "他们",
  "自己",
  "已经",
  "还是",
  "可能",
  "对于",
  "以及",
  "进行",
  "认为",
  "这种",
  "但是",
  "如果",
  "真的",
  "应该",
]);

const directions = [
  {
    id: "concept",
    title: "概念与原理",
    prompt: "回答在解释哪些概念、机制和定义？",
    pattern: /(本质|原理|概念|定义|机制|理论|理解|物理|意识|模型)?/,
  },
  {
    id: "practice",
    title: "实践与方法",
    prompt: "哪些回答给出了做法、经验或案例？",
    pattern: /(如何|怎么|方法|实践|经验|案例|步骤|操作|入手)/,
  },
  {
    id: "risk",
    title: "风险与边界",
    prompt: "哪些条件、风险和反例正在改变答案？",
    pattern: /(风险|问题|争议|错误|局限|失败|危险|安全|边界|条件)/,
  },
  {
    id: "value",
    title: "价值与判断",
    prompt: "争论背后涉及哪些取舍、责任和价值观？",
    pattern: /(价值|选择|责任|公平|影响|意义|重要|判断|道德)/,
  },
] as const;

function extractKeywords(items: LiveSourceItem[]) {
  const counts = new Map<string, number>();
  if (typeof Intl.Segmenter === "undefined") {
    return [];
  }

  const segmenter = new Intl.Segmenter("zh-CN", { granularity: "word" });
  for (const item of items) {
    for (const segment of segmenter.segment(`${item.title} ${item.excerpt}`)) {
      const word = segment.segment.trim();
      if (
        !segment.isWordLike ||
        word.length < 2 ||
        word.length > 8 ||
        stopWords.has(word)
      ) {
        continue;
      }
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word, count]) => ({ word, count }));
}

function classify(items: LiveSourceItem[], pattern: RegExp) {
  return items.filter((item) => pattern.test(`${item.title}${item.excerpt}`));
}

function normalizedDate(value: string) {
  const match = value.match(/(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (!match) return null;
  return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
}

export function LiveTopicAnalysis({
  query,
  items,
}: {
  query: string;
  items: LiveSourceItem[];
}) {
  const [activeDirection, setActiveDirection] = useState<string>("concept");
  const [leftId, setLeftId] = useState(items[0]?.id ?? "");
  const [rightId, setRightId] = useState(items[1]?.id ?? "");
  const [selectedTime, setSelectedTime] = useState<number | null>(null);
  const keywords = useMemo(() => extractKeywords(items), [items]);
  const groups = useMemo(
    () =>
      directions.map((direction) => ({
        ...direction,
        items: classify(items, direction.pattern),
      })),
    [items],
  );
  const activeGroup = groups.find((group) => group.id === activeDirection) ?? groups[0];
  const dateRange = useMemo(() => {
    const values = items
      .map((item) => item.publishedAt)
      .filter((value) => value !== "时间未知")
      .sort();
    return values.length > 0
      ? `${values[0]} → ${values[values.length - 1]}`
      : "来源时间不足";
  }, [items]);
  const timeline = useMemo(() => {
    const groups = new Map<string, LiveSourceItem[]>();
    for (const item of items) {
      const date = normalizedDate(item.publishedAt);
      if (!date) continue;
      const current = groups.get(date) ?? [];
      current.push(item);
      groups.set(date, current);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, dateItems]) => ({ date, items: dateItems }));
  }, [items]);
  const left = items.find((item) => item.id === leftId) ?? items[0];
  const right = items.find((item) => item.id === rightId) ?? items[1];
  const activeTimeIndex =
    selectedTime === null
      ? Math.max(0, timeline.length - 1)
      : Math.min(selectedTime, timeline.length - 1);
  const activeTime = timeline[activeTimeIndex];

  return (
    <section className="live-topic-analysis">
      <div className="live-analysis-heading">
        <div>
          <span className="cosmic-overline">SOURCE-BASED DEEP DIVE</span>
          <h2>深入剖析：这个话题正在被怎样回答</h2>
          <p>
            以下结构从本次真实搜索结果中提取，只展示来源线索和原文对照，不替来源补充未经证实的结论。
          </p>
        </div>
        <span className="analysis-data-note">
          {items.length} 条来源 · 时间跨度 {dateRange}
        </span>
      </div>

      <div className="live-analysis-overview">
        <div className="analysis-question-core">
          <span>正在拆解</span>
          <strong>{query}</strong>
          <small>概念 → 分歧 → 来源对照 → 继续追问</small>
        </div>
        <div className="analysis-direction-list">
          {groups.map((group, index) => (
            <button
              type="button"
              className={activeGroup.id === group.id ? "is-active" : ""}
              onClick={() => setActiveDirection(group.id)}
              key={group.id}
            >
              <span>0{index + 1}</span>
              <strong>{group.title}</strong>
              <small>{group.items.length} 条回答涉及</small>
            </button>
          ))}
        </div>
      </div>

      <div className="live-analysis-detail">
        <div>
          <span className="cosmic-overline">{activeGroup.title}</span>
          <h3>{activeGroup.prompt}</h3>
          <p>
            自动匹配只表示回答中可能涉及这一方向，不代表完整观点已经被准确分类。
          </p>
        </div>
        <div className="analysis-source-chips">
          {(activeGroup.items.length > 0 ? activeGroup.items : items.slice(0, 3))
            .slice(0, 4)
            .map((item) => (
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                key={item.id}
              >
                <span>{item.author}</span>
                <strong>{item.title}</strong>
                <small>打开原回答 ↗</small>
              </a>
            ))}
        </div>
      </div>

      <div className="analysis-keywords">
        <span className="cosmic-overline">RECURRING CONCEPTS</span>
        <h3>回答中反复出现的概念</h3>
        <div>
          {keywords.map((keyword) => (
            <span key={keyword.word}>
              {keyword.word}
              <small>{keyword.count}</small>
            </span>
          ))}
        </div>
        <p>词频只代表这些搜索结果中的重复程度，不代表概念的重要性或正确性。</p>
      </div>

      <div className="analysis-timeline">
        <div className="analysis-timeline-heading">
          <div>
            <span className="cosmic-overline">SOURCE TIMELINE</span>
            <h3>来源时间轴：回答在不同时间如何出现</h3>
          </div>
          <span>{timeline.length} 个时间节点</span>
        </div>
        {timeline.length > 0 ? (
          <>
            <div className="analysis-timeline-rail">
              <span className="analysis-timeline-line" />
              {timeline.map((point, index) => (
                <button
                  type="button"
                  className={activeTimeIndex === index ? "is-active" : ""}
                  onClick={() => setSelectedTime(index)}
                  key={point.date}
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{point.date.replaceAll("-", ".")}</strong>
                  <small>{point.items.length} 条来源</small>
                  <i />
                </button>
              ))}
            </div>
            {activeTime && (
              <div className="analysis-timeline-detail">
                <div>
                  <span>所选时间</span>
                  <strong>{activeTime.date.replaceAll("-", ".")}</strong>
                  <p>
                    该日期包含本次检索到的公开发布来源。发布时间不代表讨论在这一天开始或结束。
                  </p>
                </div>
                <div className="analysis-timeline-sources">
                  {activeTime.items.map((item) => (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      key={item.id}
                    >
                      <span>{item.author}</span>
                      <strong>{item.title}</strong>
                      <p>{item.excerpt}</p>
                      <small>打开原回答 ↗</small>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="analysis-timeline-empty">
            当前来源缺少可用的发布时间，暂时无法生成时间轴。
          </p>
        )}
      </div>

      <div className="analysis-compare">
        <div className="live-analysis-compare-head">
          <div>
            <span className="cosmic-overline">COMPARE ORIGINAL SOURCES</span>
            <h3>选择两条回答，直接对照原文</h3>
          </div>
        </div>
        <div className="analysis-selectors">
          <label>
            回答 A
            <select value={left?.id ?? ""} onChange={(event) => setLeftId(event.target.value)}>
              {items.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.author}：{item.title.slice(0, 34)}
                </option>
              ))}
            </select>
          </label>
          <label>
            回答 B
            <select value={right?.id ?? ""} onChange={(event) => setRightId(event.target.value)}>
              {items.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.author}：{item.title.slice(0, 34)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="analysis-compare-grid">
          {[left, right].filter(Boolean).map((item, index) => (
            <article key={item.id}>
              <span>回答 {index === 0 ? "A" : "B"}</span>
              <h4>{item.title}</h4>
              <small>{item.author} · {item.publishedAt}</small>
              <p>{item.excerpt}</p>
              <a href={item.url} target="_blank" rel="noreferrer">
                回到原文核对 ↗
              </a>
            </article>
          ))}
        </div>
        <p className="analysis-disclaimer">
          这只是原文摘要的并排呈现。真正的分歧需要回到完整回答，并检查各自的条件、证据和语境。
        </p>
      </div>

      <div className="analysis-next-questions">
        <span className="cosmic-overline">NEXT QUESTIONS</span>
        <h3>从这个话题继续追问</h3>
        <div>
          {[
            `“${query}”中的关键词分别是什么意思？`,
            "哪些条件会让这个问题得出相反答案？",
            "当前讨论中还有哪些问题没有被回答？",
          ].map((prompt) => (
            <span key={prompt}>{prompt}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
