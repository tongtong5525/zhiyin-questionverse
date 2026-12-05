import type { ExplorationVisit } from "./exploration-client";
import {
  isQuestionId,
  normalizeQuestionText,
  questionStorageIdentity,
} from "./question-identity";

export type TreeDomainId =
  | "education"
  | "technology"
  | "society"
  | "culture"
  | "nature"
  | "thought";

export type TreeDomain = {
  id: TreeDomainId;
  label: string;
  color: string;
  pale: string;
  x: number;
  y: number;
  angle: number;
  topics: TreeTopic[];
};

export type TreeTopic = {
  id: string;
  title: string;
  href: string;
  domain: TreeDomainId;
  leafCount: number;
  completed: boolean;
  visitedAt?: string;
};

export const domainMeta: Record<
  TreeDomainId,
  { label: string; color: string; pale: string }
> = {
  education: {
    label: "教育与成长",
    color: "#e6c47f",
    pale: "#f4e3b9",
  },
  technology: {
    label: "科技与职业",
    color: "#77bfd2",
    pale: "#c2e6ec",
  },
  society: {
    label: "社会与关系",
    color: "#d49bbb",
    pale: "#f0cfdf",
  },
  culture: {
    label: "文化与表达",
    color: "#b5a2df",
    pale: "#ddd3f4",
  },
  nature: {
    label: "自然与科学",
    color: "#75c4a3",
    pale: "#c1ebdd",
  },
  thought: {
    label: "思想与选择",
    color: "#e1a979",
    pale: "#f2d1b4",
  },
};

const domainPositions: Record<
  TreeDomainId,
  { x: number; y: number; angle: number }
> = {
  education: { x: 215, y: 285, angle: -2.55 },
  technology: { x: 785, y: 255, angle: -0.5 },
  society: { x: 250, y: 455, angle: -2.2 },
  culture: { x: 755, y: 430, angle: -0.95 },
  nature: { x: 380, y: 160, angle: -1.9 },
  thought: { x: 625, y: 125, angle: -1.15 },
};

const sampleTopics: Omit<TreeTopic, "domain">[] = [
  {
    id: "postgrad-or-job",
    title: "大学生应该考研还是就业？",
    href: "/question/postgrad-or-job?q=%E5%A4%A7%E5%AD%A6%E7%94%9F%E5%BA%94%E8%AF%A5%E8%80%83%E7%A0%94%E8%BF%98%E6%98%AF%E5%B0%B1%E4%B8%9A",
    leafCount: 5,
    completed: true,
  },
  {
    id: "ai-teacher",
    title: "AI 会取代教师吗？",
    href: "/question/ai-teacher?q=AI%20%E4%BC%9A%E5%8F%96%E4%BB%A3%E6%95%99%E5%B8%88%E5%90%97",
    leafCount: 4,
    completed: true,
  },
  {
    id: "online-education",
    title: "在线教育真正解决了什么？",
    href: "/explore?q=%E5%9C%A8%E7%BA%BF%E6%95%99%E8%82%B2%E7%9C%9F%E6%AD%A3%E8%A7%A3%E5%86%B3%E4%BA%86%E4%BB%80%E4%B9%88",
    leafCount: 3,
    completed: false,
  },
  {
    id: "ai-career",
    title: "AI 会取代哪些职业？",
    href: "/explore?q=AI%20%E4%BC%9A%E5%8F%96%E4%BB%A3%E5%93%AA%E4%BA%9B%E8%81%8C%E4%B8%9A",
    leafCount: 4,
    completed: true,
  },
  {
    id: "ai-consciousness",
    title: "人工智能有没有意识？",
    href: "/explore?q=%E4%BA%BA%E5%B7%A5%E6%99%BA%E8%83%BD%E6%9C%89%E6%B2%A1%E6%9C%89%E6%84%8F%E8%AF%86",
    leafCount: 3,
    completed: false,
  },
  {
    id: "autonomous-driving",
    title: "自动驾驶真的安全吗？",
    href: "/explore?q=%E8%87%AA%E5%8A%A8%E9%A9%BE%E9%A9%B6%E7%9C%9F%E7%9A%84%E5%AE%89%E5%85%A8%E5%90%97",
    leafCount: 3,
    completed: false,
  },
  {
    id: "marriage",
    title: "年轻人为什么不愿意结婚？",
    href: "/explore?q=%E5%B9%B4%E8%BD%BB%E4%BA%BA%E4%B8%BA%E4%BB%80%E4%B9%88%E4%B8%8D%E6%84%BF%E6%84%8F%E7%BB%93%E5%A9%9A",
    leafCount: 4,
    completed: true,
  },
  {
    id: "friendship",
    title: "为什么越长大越难交朋友？",
    href: "/explore?q=%E4%B8%BA%E4%BB%80%E4%B9%88%E8%B6%8A%E9%95%BF%E5%A4%A7%E8%B6%8A%E9%9A%BE%E4%BA%A4%E6%9C%8B%E5%8F%8B",
    leafCount: 3,
    completed: false,
  },
  {
    id: "classics",
    title: "经典作品为什么会被反复重读？",
    href: "/explore?q=%E7%BB%8F%E5%85%B8%E4%BD%9C%E5%93%81%E4%B8%BA%E4%BB%80%E4%B9%88%E4%BC%9A%E8%A2%AB%E5%8F%8D%E5%A4%8D%E9%87%8D%E8%AF%BB",
    leafCount: 3,
    completed: false,
  },
  {
    id: "short-video-aesthetic",
    title: "短视频正在改变审美吗？",
    href: "/explore?q=%E7%9F%AD%E8%A7%86%E9%A2%91%E6%AD%A3%E5%9C%A8%E6%94%B9%E5%8F%98%E5%AE%A1%E7%BE%8E%E5%90%97",
    leafCount: 3,
    completed: true,
  },
  {
    id: "quantum",
    title: "人类真的理解量子力学吗？",
    href: "/explore?q=%E4%BA%BA%E7%B1%BB%E7%9C%9F%E7%9A%84%E7%90%86%E8%A7%A3%E9%87%8F%E5%AD%90%E5%8A%9B%E5%AD%A6%E5%90%97",
    leafCount: 3,
    completed: false,
  },
  {
    id: "cancer",
    title: "为什么还没有治愈癌症？",
    href: "/explore?q=%E4%B8%BA%E4%BB%80%E4%B9%88%E8%BF%98%E6%B2%A1%E6%9C%89%E6%B2%BB%E6%84%88%E7%99%8C%E7%97%87",
    leafCount: 3,
    completed: false,
  },
  {
    id: "stability-freedom",
    title: "人应该追求稳定还是自由？",
    href: "/explore?q=%E4%BA%BA%E5%BA%94%E8%AF%A5%E8%BF%BD%E6%B1%82%E7%A8%B3%E5%AE%9A%E8%BF%98%E6%98%AF%E8%87%AA%E7%94%B1",
    leafCount: 3,
    completed: true,
  },
];

const sampleAssignments: Record<string, TreeDomainId> = {
  "postgrad-or-job": "education",
  "ai-teacher": "education",
  "online-education": "education",
  "ai-career": "technology",
  "ai-consciousness": "technology",
  "autonomous-driving": "technology",
  marriage: "society",
  friendship: "society",
  classics: "culture",
  "short-video-aesthetic": "culture",
  quantum: "nature",
  cancer: "nature",
  "stability-freedom": "thought",
};

function buildDomains(
  topics: TreeTopic[],
): TreeDomain[] {
  return (Object.keys(domainMeta) as TreeDomainId[])
    .map((id) => {
      const meta = domainMeta[id];
      const position = domainPositions[id];
      return {
        id,
        label: meta.label,
        color: meta.color,
        pale: meta.pale,
        ...position,
        topics: topics.filter((topic) => topic.domain === id),
      };
    })
    .filter((domain) => domain.topics.length > 0);
}

export const sampleTreeDomains = buildDomains(
  sampleTopics.map((topic) => ({
    ...topic,
    domain: sampleAssignments[topic.id] ?? "thought",
  })),
);

function inferDomain(visit: ExplorationVisit): TreeDomainId {
  const text = `${visit.id} ${visit.question} ${visit.eyebrow} ${visit.href}`;
  if (/(教育|教师|考研|学习|学校|成长|education)/i.test(text)) {
    return "education";
  }
  if (/(科技|职业|AI|人工智能|编程|代码|自动驾驶|technology)/i.test(text)) {
    return "technology";
  }
  if (/(社会|关系|结婚|朋友|家庭|society)/i.test(text)) {
    return "society";
  }
  if (/(文化|娱乐|电影|短视频|作品|审美)/.test(text)) {
    return "culture";
  }
  if (/(科学|自然|量子|癌症|世界)/.test(text)) {
    return "nature";
  }
  return "thought";
}

export function buildActualTree(
  visits: ExplorationVisit[],
  completedIds: string[] = [],
) {
  const idsByQuestionText = new Map<string, Set<string>>();
  visits.forEach((visit) => {
    if (!isQuestionId(visit.questionId)) return;
    const title = normalizeQuestionText(visit.question).toLocaleLowerCase(
      "zh-CN",
    );
    const ids = idsByQuestionText.get(title) ?? new Set<string>();
    ids.add(visit.questionId.toLowerCase());
    idsByQuestionText.set(title, ids);
  });
  const idByQuestionText = new Map<string, string>();
  idsByQuestionText.forEach((ids, title) => {
    if (ids.size === 1) idByQuestionText.set(title, [...ids][0]);
  });
  const completed = new Set(
    completedIds.map((value) => {
      const normalized = value.trim();
      if (normalized.startsWith("id:") && isQuestionId(normalized.slice(3))) {
        return normalized.slice(3).toLowerCase();
      }
      if (normalized.startsWith("q:")) {
        const title = normalizeQuestionText(normalized.slice(2));
        return (
          idByQuestionText.get(title.toLocaleLowerCase("zh-CN")) ??
          questionStorageIdentity(title)
        );
      }
      return isQuestionId(normalized)
        ? normalized.toLowerCase()
        : normalized;
    }),
  );
  const unique = new Map<string, ExplorationVisit>();
  visits.forEach((visit) => {
    const questionId = isQuestionId(visit.questionId)
      ? visit.questionId.trim().toLowerCase()
      : visit.id.startsWith("id:") && isQuestionId(visit.id.slice(3))
        ? visit.id.slice(3).trim().toLowerCase()
        : isQuestionId(visit.id)
          ? visit.id.trim().toLowerCase()
          : undefined;
    const identity = questionStorageIdentity(visit.question, questionId);
    if (!unique.has(identity)) {
      unique.set(identity, {
        ...visit,
        id: identity,
        questionId,
      });
    }
  });

  const topics = [...unique.values()].map((visit) => ({
    id: visit.id,
    title: visit.question,
    href: visit.href,
    domain: inferDomain(visit),
    leafCount: 2,
    completed: completed.has(visit.id),
    visitedAt: visit.visitedAt,
  }));

  return buildDomains(topics);
}
