import type {
  KnowledgeCategoryValue,
  LiveSourceItem,
} from "./live-search-types";

export const SEARCH_SORT_OPTIONS = [
  { value: "composite", label: "综合推荐" },
  { value: "votes", label: "点赞量最高" },
  { value: "latest", label: "最新发布" },
  { value: "relevance", label: "相关度最高" },
] as const;

export const CONTENT_TYPE_OPTIONS = [
  { value: "all", label: "全部内容" },
  { value: "answer", label: "知乎回答" },
  { value: "article", label: "知乎文章" },
  { value: "question", label: "知乎问题" },
  {
    value: "ai-interpretation",
    label: "AI 知识解读",
    note: "独立区域 / 不计入来源",
  },
] as const;

export const DOMAIN_OPTIONS = [
  { value: "all", label: "全部领域" },
  { value: "technology", label: "科技" },
  { value: "education", label: "教育" },
  { value: "culture", label: "文化" },
  { value: "society", label: "社会" },
  { value: "life", label: "生活" },
  { value: "art", label: "艺术" },
  { value: "uncategorized", label: "未分类" },
] as const;

export const DEPTH_OPTIONS = [
  { value: "all", label: "全部深度" },
  { value: "beginner", label: "入门了解" },
  { value: "intermediate", label: "进阶探索" },
  { value: "advanced", label: "专业深入" },
  { value: "uncategorized", label: "未分类" },
] as const;

export type SearchSort = (typeof SEARCH_SORT_OPTIONS)[number]["value"];
export type ContentTypeFilter =
  (typeof CONTENT_TYPE_OPTIONS)[number]["value"];
export type DomainFilter = (typeof DOMAIN_OPTIONS)[number]["value"];
export type DepthFilter = (typeof DEPTH_OPTIONS)[number]["value"];
export type ClassifiedDomain = Exclude<DomainFilter, "all">;
export type ClassifiedDepth = Exclude<DepthFilter, "all">;
export type ContentKind = Exclude<ContentTypeFilter, "all">;

export type SearchFilters = {
  contentType: ContentTypeFilter;
  domain: DomainFilter;
  depth: DepthFilter;
  sort: SearchSort;
  knowledgeCategory?: KnowledgeCategoryValue | "all";
};

export type ClassificationEvidence = {
  field: "title" | "excerpt";
  term: string;
  weight: number;
};

export type ClassificationResult<T extends string> = {
  value: T;
  label: string;
  confidence: number;
  evidence: ClassificationEvidence[];
  scores: Partial<Record<T, number>>;
  unclassifiedReason: string | null;
};

export type ScoreComponents = {
  relevance: number | null;
  voteUp: number | null;
  comments: number | null;
  authority: number | null;
  freshness: number | null;
};

export type CompositeCoverageTier =
  | "complete"
  | "substantial"
  | "partial"
  | "sparse";

export type AnalyzedSearchItem = {
  item: LiveSourceItem;
  originalIndex: number;
  contentKind: ContentKind | "unknown";
  domain: ClassificationResult<ClassifiedDomain>;
  depth: ClassificationResult<ClassifiedDepth>;
  components: ScoreComponents;
  known: {
    ranking: boolean;
    voteUp: boolean;
    comments: boolean;
    authority: boolean;
    createTime: boolean;
  };
  createTime: number | null;
  qualityScore: number | null;
  compositeCoverage: number;
  compositeFieldCount: number;
  compositeCoverageTier: CompositeCoverageTier;
  knowledgeCategory: KnowledgeCategoryValue;
  knowledgeCategoryLabel: string;
  knowledgeCategoryConfidence: number;
  knowledgeCategoryEvidence: string[];
  knowledgeCategoryReason: string;
};

export const DEFAULT_SEARCH_FILTERS: SearchFilters = {
  contentType: "all",
  domain: "all",
  depth: "all",
  sort: "composite",
  knowledgeCategory: "all",
};

export const COMPOSITE_WEIGHTS = {
  relevance: 0.55,
  voteUp: 0.2,
  comments: 0.1,
  authority: 0.08,
  freshness: 0.07,
} as const;

export const FRESHNESS_HALF_LIFE_DAYS = 180;

const DOMAIN_LABELS: Record<ClassifiedDomain, string> = {
  technology: "科技",
  education: "教育",
  culture: "文化",
  society: "社会",
  life: "生活",
  art: "艺术",
  uncategorized: "未分类",
};

const DEPTH_LABELS: Record<ClassifiedDepth, string> = {
  beginner: "入门了解",
  intermediate: "进阶探索",
  advanced: "专业深入",
  uncategorized: "未分类",
};

type RuleTerm = {
  term: string;
  weight: number;
  specific?: boolean;
};

type ClassificationRule<T extends string> = {
  value: T;
  label: string;
  terms: readonly RuleTerm[];
};

const DOMAIN_RULES: readonly ClassificationRule<
  Exclude<ClassifiedDomain, "uncategorized">
>[] = [
  {
    value: "technology",
    label: "科技",
    terms: [
      { term: "机器学习", weight: 5, specific: true },
      { term: "深度学习", weight: 5, specific: true },
      { term: "人工智能", weight: 5, specific: true },
      { term: "神经网络", weight: 4.5, specific: true },
      { term: "科技", weight: 2.5 },
      { term: "技术", weight: 1.5 },
      { term: "计算机", weight: 3 },
      { term: "编程", weight: 3 },
      { term: "算法", weight: 2.2 },
      { term: "cuda", weight: 3.5 },
      { term: "transformer", weight: 3.5 },
      { term: "开源软件", weight: 3.5, specific: true },
      { term: "芯片", weight: 3 },
      { term: "互联网技术", weight: 3.5, specific: true },
    ],
  },
  {
    value: "education",
    label: "教育",
    terms: [
      { term: "在线教育", weight: 5, specific: true },
      { term: "教育技术", weight: 5, specific: true },
      { term: "教师", weight: 4 },
      { term: "教育", weight: 4 },
      { term: "学生", weight: 3 },
      { term: "课堂", weight: 3 },
      { term: "学校", weight: 2.5 },
      { term: "课程", weight: 2 },
      { term: "教材", weight: 2.5 },
      { term: "考研", weight: 4 },
      { term: "招生", weight: 3 },
      { term: "考试", weight: 3 },
      { term: "培养方案", weight: 3.5, specific: true },
      { term: "教学", weight: 3 },
    ],
  },
  {
    value: "culture",
    label: "文化",
    terms: [
      { term: "文化", weight: 4 },
      { term: "文学", weight: 4 },
      { term: "历史", weight: 2.5 },
      { term: "传统", weight: 2 },
      { term: "诗词", weight: 4 },
      { term: "戏剧", weight: 3 },
      { term: "博物馆", weight: 3, specific: true },
      { term: "民俗研究", weight: 3.5, specific: true },
      { term: "考古", weight: 4 },
      { term: "电影史", weight: 3.5, specific: true },
    ],
  },
  {
    value: "society",
    label: "社会",
    terms: [
      { term: "社会问题", weight: 5, specific: true },
      { term: "社会", weight: 3 },
      { term: "法律", weight: 3.5 },
      { term: "政策", weight: 3 },
      { term: "制度", weight: 2.5 },
      { term: "经济", weight: 3 },
      { term: "就业", weight: 3 },
      { term: "城市治理", weight: 4, specific: true },
      { term: "公共", weight: 2 },
      { term: "舆论", weight: 3 },
      { term: "劳动关系", weight: 4, specific: true },
      { term: "平台责任", weight: 3.5, specific: true },
    ],
  },
  {
    value: "life",
    label: "生活",
    terms: [
      { term: "生活", weight: 3 },
      { term: "健康", weight: 3 },
      { term: "饮食", weight: 3 },
      { term: "睡眠", weight: 3 },
      { term: "家庭", weight: 3 },
      { term: "婚姻", weight: 3.5 },
      { term: "情感", weight: 2.5 },
      { term: "旅行", weight: 3 },
      { term: "消费", weight: 2 },
      { term: "宠物", weight: 3.5 },
      { term: "养猫", weight: 3.5 },
      { term: "生活习惯", weight: 4, specific: true },
    ],
  },
  {
    value: "art",
    label: "艺术",
    terms: [
      { term: "视觉艺术", weight: 5, specific: true },
      { term: "艺术", weight: 5 },
      { term: "绘画", weight: 4, specific: true },
      { term: "摄影", weight: 4, specific: true },
      { term: "雕塑", weight: 4, specific: true },
      { term: "美术", weight: 4, specific: true },
      { term: "审美", weight: 4 },
      { term: "插画", weight: 4, specific: true },
      { term: "音乐", weight: 3 },
      { term: "设计师", weight: 3 },
    ],
  },
];

const DEPTH_RULES: readonly ClassificationRule<
  Exclude<ClassifiedDepth, "uncategorized">
>[] = [
  {
    value: "beginner",
    label: "入门了解",
    terms: [
      { term: "入门", weight: 4 },
      { term: "零基础", weight: 4.5 },
      { term: "从零开始", weight: 4 },
      { term: "新手", weight: 3.5 },
      { term: "初学者", weight: 3.5 },
      { term: "是什么", weight: 3 },
      { term: "怎么理解", weight: 2.5 },
      { term: "通俗", weight: 3 },
      { term: "一看就懂", weight: 4 },
      { term: "基础概念", weight: 3 },
    ],
  },
  {
    value: "intermediate",
    label: "进阶探索",
    terms: [
      { term: "进阶", weight: 4 },
      { term: "系统学习", weight: 3.5 },
      { term: "学习路线", weight: 3.5 },
      { term: "实践", weight: 2.2 },
      { term: "应用", weight: 2 },
      { term: "案例", weight: 2.2 },
      { term: "步骤", weight: 1.8 },
      { term: "教程", weight: 2.5 },
      { term: "方法论", weight: 2.5 },
    ],
  },
  {
    value: "advanced",
    label: "专业深入",
    terms: [
      { term: "训练原理", weight: 5 },
      { term: "反向传播", weight: 5 },
      { term: "梯度下降", weight: 4 },
      { term: "优化方法", weight: 4 },
      { term: "损失函数", weight: 4 },
      { term: "参数更新", weight: 4 },
      { term: "数学原理", weight: 4 },
      { term: "公式", weight: 3 },
      { term: "推导", weight: 4 },
      { term: "证明", weight: 3.5 },
      { term: "定理", weight: 3.5 },
      { term: "代码", weight: 2.5 },
      { term: "实现", weight: 2.5 },
      { term: "模型训练", weight: 4 },
      { term: "训练", weight: 2.2 },
      { term: "算法", weight: 2 },
      { term: "神经网络", weight: 2.5 },
      { term: "源码", weight: 4 },
      { term: "论文", weight: 3 },
      { term: "实验", weight: 2 },
      { term: "cuda", weight: 4 },
      { term: "python", weight: 2.5 },
      { term: "transformer", weight: 3 },
      { term: "概率统计", weight: 3 },
      { term: "决策树", weight: 2 },
      { term: "线性回归", weight: 2.5 },
    ],
  },
];

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function finiteNumber(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : null;
}

export function getCreateTimestamp(item: LiveSourceItem) {
  const value =
    finiteNumber(item.raw.CreateTime) ?? finiteNumber(item.createTime);
  return value !== null && value > 0 ? value : null;
}

export function getVoteUpCount(item: LiveSourceItem) {
  return (
    finiteNumber(item.raw.VoteUpCount) ??
    finiteNumber(item.voteUpCount)
  );
}

export function getCommentCount(item: LiveSourceItem) {
  return (
    finiteNumber(item.raw.CommentCount) ??
    finiteNumber(item.commentCount)
  );
}

export function getRankingScore(item: LiveSourceItem) {
  return (
    finiteNumber(item.raw.RankingScore) ??
    finiteNumber(item.rankingScore)
  );
}

export function getAuthorityLevel(item: LiveSourceItem) {
  const parsed = Number(item.raw.AuthorityLevel ?? item.authorityLevel);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 4
    ? parsed
    : null;
}

export function normalizeLogCount(
  value: number | null,
  maximum: number | null,
) {
  if (value === null || maximum === null || value < 0) return 0;
  if (maximum <= 0) return 0;
  return clamp(
    Math.log1p(value) / Math.max(Math.log1p(maximum), Number.EPSILON),
  );
}

export function normalizeFixedRange(
  value: number | null,
  minimum: number,
  maximum: number,
) {
  if (value === null || maximum <= minimum) return 0;
  return clamp((value - minimum) / (maximum - minimum));
}

export function calculateFreshness(
  createTime: number | null,
  referenceTime: number,
) {
  if (createTime === null || !Number.isFinite(referenceTime)) return 0;
  const ageDays = Math.max(0, (referenceTime - createTime * 1000) / 86_400_000);
  return Math.pow(0.5, ageDays / FRESHNESS_HALF_LIFE_DAYS);
}

function normalizeRankingScores(items: LiveSourceItem[]) {
  const values = items
    .map(getRankingScore)
    .filter((value): value is number => value !== null);
  if (values.length === 0) {
    return new Map<number, number>();
  }
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const normalized = new Map<number, number>();
  for (const value of values) {
    normalized.set(
      value,
      minimum === maximum ? 1 : (value - minimum) / (maximum - minimum),
    );
  }
  return normalized;
}

function getReferenceTime(items: LiveSourceItem[], retrievedAt: string) {
  const retrievedTime = Date.parse(retrievedAt);
  if (Number.isFinite(retrievedTime)) return retrievedTime;
  const createTimes = items
    .map(getCreateTimestamp)
    .filter((value): value is number => value !== null);
  return createTimes.length > 0
    ? Math.max(...createTimes) * 1000
    : Date.now();
}

function normalizeClassificationText(value: string) {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("zh-CN")
    .replace(/\s+/g, " ")
    .trim();
}

function classify<T extends string>(
  rules: readonly ClassificationRule<T>[],
  labels: Record<T | "uncategorized", string>,
  item: LiveSourceItem,
  minimumScore: number,
  minimumMargin: number,
) {
  const fields = [
    {
      field: "title" as const,
      text: normalizeClassificationText(item.title),
      multiplier: 1.6,
    },
    {
      field: "excerpt" as const,
      text: normalizeClassificationText(item.excerpt),
      multiplier: 1,
    },
  ];
  const allTerms = [
    ...new Map(
      rules.flatMap((rule) =>
        rule.terms.map((term) => [term.term, term] as const),
      ),
    ).values(),
  ];
  const matchedTermsByField = new Map(
    fields.map((source) => {
      const matched = allTerms.filter((term) =>
        source.text.includes(term.term),
      );
      const allowed = matched.filter(
        (term) =>
          !matched.some(
            (candidate) =>
              candidate.term !== term.term &&
              candidate.term.length > term.term.length &&
              candidate.term.includes(term.term),
          ),
      );
      return [source.field, new Set(allowed.map((term) => term.term))];
    }),
  );
  const scores: Partial<Record<T, number>> = {};
  const evidenceByValue = new Map<T, ClassificationEvidence[]>();

  for (const rule of rules) {
    let score = 0;
    const evidence: ClassificationEvidence[] = [];
    for (const ruleTerm of rule.terms) {
      for (const source of fields) {
        if (!matchedTermsByField.get(source.field)?.has(ruleTerm.term)) {
          continue;
        }
        const weighted = ruleTerm.weight * source.multiplier;
        score += weighted;
        evidence.push({
          field: source.field,
          term: ruleTerm.term,
          weight: Number(weighted.toFixed(3)),
        });
      }
    }
    if (score > 0) {
      scores[rule.value] = Number(score.toFixed(3));
      evidenceByValue.set(
        rule.value,
        evidence.sort((left, right) => right.weight - left.weight),
      );
    }
  }

  const ranked = [...evidenceByValue.entries()].sort(
    ([leftValue, leftEvidence], [rightValue, rightEvidence]) =>
      (scores[rightValue] ?? 0) - (scores[leftValue] ?? 0) ||
      rightEvidence.length - leftEvidence.length ||
      leftValue.localeCompare(rightValue),
  );
  const top = ranked[0];
  if (!top) {
    return {
      value: "uncategorized" as const,
      label: labels.uncategorized,
      confidence: 0,
      evidence: [],
      scores,
      unclassifiedReason: "标题与摘要中没有可验证的分类证据。",
    };
  }

  const [topValue, topEvidence] = top;
  const topScore = scores[topValue] ?? 0;
  const secondScore = ranked[1] ? scores[ranked[1][0]] ?? 0 : 0;
  const confidence = clamp(topScore / (topScore + 3.5), 0, 0.98);
  const distinctTerms = new Set(topEvidence.map((entry) => entry.term));
  const hasSpecificEvidence = topEvidence.some(
    (entry) =>
      rules
        .find((rule) => rule.value === topValue)
        ?.terms.some(
          (ruleTerm) =>
            ruleTerm.term === entry.term && ruleTerm.specific,
        ),
  );

  let unclassifiedReason: string | null = null;
  if (topScore < minimumScore || confidence < 0.6) {
    unclassifiedReason = "分类证据强度没有达到置信阈值。";
  } else if (topScore - secondScore < minimumMargin) {
    unclassifiedReason = "两个类别的证据接近，无法稳定判断。";
  } else if (distinctTerms.size < 2 && !hasSpecificEvidence) {
    unclassifiedReason =
      "只有单一泛化词或缺少独立上下文，不能据此强行归类。";
  }

  if (unclassifiedReason) {
    return {
      value: "uncategorized" as const,
      label: labels.uncategorized,
      confidence: Number(confidence.toFixed(3)),
      evidence: topEvidence.slice(0, 6),
      scores,
      unclassifiedReason,
    };
  }

  return {
    value: topValue,
    label: labels[topValue],
    confidence: Number(confidence.toFixed(3)),
    evidence: topEvidence.slice(0, 6),
    scores,
    unclassifiedReason: null,
  };
}

export function classifyDomain(item: LiveSourceItem) {
  return classify(
    DOMAIN_RULES,
    DOMAIN_LABELS,
    item,
    5,
    1.5,
  );
}

export function classifyDepth(item: LiveSourceItem) {
  return classify(
    DEPTH_RULES,
    DEPTH_LABELS,
    item,
    5,
    1.5,
  );
}

export function getContentKind(item: LiveSourceItem): ContentKind | "unknown" {
  const value =
    `${item.contentType} ${item.raw.ContentType ?? ""}`.toLocaleLowerCase(
      "zh-CN",
    );
  if (value.includes("ai知识解读") || value.includes("ai 知识解读")) {
    return "ai-interpretation";
  }
  if (
    value.includes("zhi hu answer") ||
    value.includes("知乎回答") ||
    value.includes("answer")
  ) {
    return "answer";
  }
  if (
    value.includes("zhihu article") ||
    value.includes("知乎文章") ||
    value.includes("article")
  ) {
    return "article";
  }
  if (
    value.includes("zhihu question") ||
    value.includes("知乎问题") ||
    value.includes("question") ||
    item.raw.Url?.includes("/question/")
  ) {
    return "question";
  }
  return "unknown";
}

function canonicalContentUrl(value: string) {
  try {
    const url = new URL(value);
    return `${url.hostname.toLocaleLowerCase("en-US")}${url.pathname}`.replace(
      /\/+$/,
      "",
    );
  } catch {
    return value.trim();
  }
}

export function deduplicateSearchItems(items: LiveSourceItem[]) {
  const seen = new Set<string>();
  const unique: LiveSourceItem[] = [];
  for (const item of items) {
    const contentId = item.raw.ContentID?.trim();
    const key = contentId
      ? `content:${contentId}`
      : `url:${canonicalContentUrl(item.raw.Url ?? item.url)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

export function analyzeSearchItems(
  items: LiveSourceItem[],
  retrievedAt: string,
) {
  const deduplicated = deduplicateSearchItems(items);
  const referenceTime = getReferenceTime(deduplicated, retrievedAt);
  const rankingScores = normalizeRankingScores(deduplicated);
  const votes = deduplicated
    .map(getVoteUpCount)
    .filter((value): value is number => value !== null);
  const comments = deduplicated
    .map(getCommentCount)
    .filter((value): value is number => value !== null);
  const maxVotes = votes.length > 0 ? Math.max(...votes) : null;
  const maxComments = comments.length > 0 ? Math.max(...comments) : null;

  return deduplicated.map((item, originalIndex): AnalyzedSearchItem => {
    const ranking = getRankingScore(item);
    const voteUp = getVoteUpCount(item);
    const commentCount = getCommentCount(item);
    const authority = getAuthorityLevel(item);
    const createTime = getCreateTimestamp(item);
    const components: ScoreComponents = {
      relevance:
        ranking === null ? null : rankingScores.get(ranking) ?? null,
      voteUp:
        voteUp === null ? null : normalizeLogCount(voteUp, maxVotes),
      comments:
        commentCount === null
          ? null
          : normalizeLogCount(commentCount, maxComments),
      authority:
        authority === null
          ? null
          : normalizeFixedRange(authority, 1, 4),
      freshness:
        createTime === null
          ? null
          : calculateFreshness(createTime, referenceTime),
    };
    const componentWeights = [
      ["relevance", components.relevance, COMPOSITE_WEIGHTS.relevance],
      ["voteUp", components.voteUp, COMPOSITE_WEIGHTS.voteUp],
      ["comments", components.comments, COMPOSITE_WEIGHTS.comments],
      ["authority", components.authority, COMPOSITE_WEIGHTS.authority],
      ["freshness", components.freshness, COMPOSITE_WEIGHTS.freshness],
    ] as const;
    const available: Array<readonly [number, number]> = [];
    for (const entry of componentWeights) {
      if (entry[1] !== null) {
        available.push([entry[1], entry[2]]);
      }
    }
    const availableWeight = available.reduce(
      (total, entry) => total + entry[1],
      0,
    );
    const qualityScore =
      availableWeight > 0
        ? available.reduce(
            (total, entry) => total + entry[0] * entry[1],
            0,
          ) / availableWeight
        : null;
    const compositeCoverage = Number(availableWeight.toFixed(6));
    const compositeCoverageTier: CompositeCoverageTier =
      compositeCoverage >= 0.9
        ? "complete"
        : compositeCoverage >= 0.7
          ? "substantial"
          : compositeCoverage >= 0.4
            ? "partial"
            : "sparse";

    return {
      item,
      originalIndex,
      contentKind: getContentKind(item),
      domain: classifyDomain(item),
      depth: classifyDepth(item),
      components,
      known: {
        ranking: ranking !== null,
        voteUp: voteUp !== null,
        comments: commentCount !== null,
        authority: authority !== null,
        createTime: createTime !== null,
      },
      createTime,
      qualityScore:
        qualityScore === null ? null : Number(qualityScore.toFixed(6)),
      compositeCoverage,
      compositeFieldCount: available.length,
      compositeCoverageTier,
      knowledgeCategory: item.knowledgeCategory?.value ?? "direct",
      knowledgeCategoryLabel:
        item.knowledgeCategory?.label ?? "直接匹配",
      knowledgeCategoryConfidence:
        item.knowledgeCategory?.confidence ?? 1,
      knowledgeCategoryEvidence:
        item.knowledgeCategory?.evidence ?? [],
      knowledgeCategoryReason:
        item.knowledgeCategory?.reason ?? "来自当前原词检索结果。",
    };
  });
}

function compareKnownDescending(
  left: number | null,
  right: number | null,
) {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return right - left;
}

export function compareAnalyzedSearchItems(
  left: AnalyzedSearchItem,
  right: AnalyzedSearchItem,
  sort: SearchSort,
) {
  const ranking = compareKnownDescending(
    getRankingScore(left.item),
    getRankingScore(right.item),
  );
  const votes = compareKnownDescending(
    getVoteUpCount(left.item),
    getVoteUpCount(right.item),
  );
  const latest = compareKnownDescending(left.createTime, right.createTime);

  let primary = 0;
  if (sort === "composite") {
    const coverageTier =
      compositeTierRank(right.compositeCoverageTier) -
      compositeTierRank(left.compositeCoverageTier);
    primary =
      coverageTier ||
      compareKnownDescending(left.qualityScore, right.qualityScore) ||
      right.compositeCoverage - left.compositeCoverage ||
      ranking ||
      votes ||
      latest;
  } else if (sort === "votes") {
    primary = votes || ranking || latest;
  } else if (sort === "latest") {
    primary = latest || ranking || votes;
  } else {
    primary = ranking || votes || latest;
  }

  return primary || left.originalIndex - right.originalIndex;
}

function compositeTierRank(tier: CompositeCoverageTier) {
  return {
    sparse: 0,
    partial: 1,
    substantial: 2,
    complete: 3,
  }[tier];
}

export function compositeCoverageLabel(
  tier: CompositeCoverageTier,
) {
  return {
    complete: "字段较完整",
    substantial: "字段基本可用",
    partial: "字段不足",
    sparse: "字段不足",
  }[tier];
}

export function filterAndSortSearchItems(
  analyzedItems: AnalyzedSearchItem[],
  filters: SearchFilters,
) {
  return analyzedItems
    .filter(
      (entry) =>
        (filters.contentType === "all" ||
          entry.contentKind === filters.contentType) &&
        (filters.domain === "all" ||
          entry.domain.value === filters.domain) &&
        (filters.depth === "all" ||
          entry.depth.value === filters.depth) &&
        (!filters.knowledgeCategory ||
          filters.knowledgeCategory === "all" ||
          entry.knowledgeCategory === filters.knowledgeCategory),
    )
    .sort((left, right) =>
      compareAnalyzedSearchItems(left, right, filters.sort),
    );
}

export function buildSearchResults(
  items: LiveSourceItem[],
  filters: SearchFilters,
  retrievedAt: string,
) {
  const analyzed = analyzeSearchItems(items, retrievedAt);
  return {
    analyzed,
    filtered: filterAndSortSearchItems(analyzed, filters),
    deduplicatedCount: analyzed.length,
  };
}

export function hasActiveSearchFilters(filters: SearchFilters) {
  return (
    filters.contentType !== "all" ||
    filters.domain !== "all" ||
    filters.depth !== "all" ||
    (Boolean(filters.knowledgeCategory) &&
      filters.knowledgeCategory !== "all")
  );
}

export function classificationTooltip(
  result:
    | ClassificationResult<ClassifiedDomain>
    | ClassificationResult<ClassifiedDepth>,
) {
  const evidence = result.evidence
    .slice(0, 3)
    .map((entry) => `${entry.term}（${entry.field === "title" ? "标题" : "摘要"}）`)
    .join("、");
  if (result.unclassifiedReason) {
    return `${result.unclassifiedReason}${evidence ? ` 参考证据：${evidence}` : ""}`;
  }
  return `知因侧确定性分类；置信度 ${Math.round(result.confidence * 100)}%${evidence ? `；依据：${evidence}` : ""}`;
}
