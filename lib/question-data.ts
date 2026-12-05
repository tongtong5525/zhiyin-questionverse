export type Stance = "support" | "oppose" | "conditional" | "neutral";

export type DimensionId =
  | "all"
  | "work"
  | "relationship"
  | "learning"
  | "equity";

export type RelationType =
  | "supports"
  | "challenges"
  | "supplements"
  | "condition_difference"
  | "scenario_difference";

export type Source = {
  id: string;
  title: string;
  author: string;
  authorBadge: string;
  kind: string;
  excerpt: string;
  publishedAt: string;
  voteUpCount: number;
  note: string;
  url: string;
  isDemoEntry: boolean;
};

export type Viewpoint = {
  id: string;
  title: string;
  shortTitle: string;
  claim: string;
  stance: Stance;
  reason: string;
  conditions: string;
  boundary: string;
  commonGround: string;
  sourceIds: string[];
  dimensions: Exclude<DimensionId, "all">[];
  position: { x: number; y: number };
  tone: "blue" | "orange" | "green" | "violet" | "slate" | "red";
};

export type ViewEdge = {
  id: string;
  from: string;
  to: string;
  relation: RelationType;
};

export const stanceMeta: Record<
  Stance,
  { label: string; className: string }
> = {
  support: { label: "支持", className: "stance-support" },
  oppose: { label: "反对", className: "stance-oppose" },
  conditional: { label: "条件性", className: "stance-conditional" },
  neutral: { label: "中立", className: "stance-neutral" },
};

export const dimensionMeta: Record<
  DimensionId,
  { label: string; description: string }
> = {
  all: {
    label: "全部展签",
    description: "从不同职能与价值边界理解这场讨论",
  },
  work: {
    label: "效率与分工",
    description: "AI 会接手哪些工作，教师的工作结构如何改变",
  },
  relationship: {
    label: "关系与育人",
    description: "情感劳动、价值引导和师生关系是否可以被替代",
  },
  learning: {
    label: "学习和评价",
    description: "个性化学习、评价方式与教师专业判断如何相互作用",
  },
  equity: {
    label: "公平与治理",
    description: "技术进入教育后，谁获益、谁承担新的风险",
  },
};

export const sources: Source[] = [
  {
    id: "source-work",
    title: "你觉得 AI 替代教师还有多远？",
    author: "Noyo",
    authorBadge: "一线教师",
    kind: "知乎回答",
    excerpt:
      "AI 制作的交互式网页能扩展课堂表达，但按生成框架上课仍然牵强；最终质量取决于教师能否把课堂条件转化为可执行的教学设计。",
    publishedAt: "2026.10.19",
    voteUpCount: 437,
    note: "真实知乎回答。摘要根据检索返回内容压缩，完整内容请回到原回答。",
    url: "https://www.zhihu.com/question/2085656644793398887/answer/2095327413890703898",
    isDemoEntry: false,
  },
  {
    id: "source-personalized",
    title: "AI 有没有可能在十年内完全替代教师这个行业？",
    author: "加肥猫",
    authorBadge: "南开大学 理学博士",
    kind: "知乎回答",
    excerpt:
      "知识获取变得容易后，稀缺资源转向学习与应用知识的能力。AI 会改变教师的要求，但并不意味着教师行业因此消失。",
    publishedAt: "2026.10.16",
    voteUpCount: 30,
    note: "真实知乎回答。摘要根据检索返回内容压缩，完整内容请回到原回答。",
    url: "https://www.zhihu.com/question/6947040839/answer/2094473790457757955",
    isDemoEntry: false,
  },
  {
    id: "source-emotion",
    title: "你觉得 AI 替代教师还有多远？",
    author: "rq cen",
    authorBadge: "新知答主",
    kind: "知乎回答",
    excerpt:
      "越是低学龄和低分段，教师越是在做管理、引导和约束，而不只是讲知识。学习发生的最大阻碍并非资源不足。",
    publishedAt: "2026.10.19",
    voteUpCount: 137,
    note: "真实知乎回答。摘要根据检索返回内容压缩，完整内容请回到原回答。",
    url: "https://www.zhihu.com/question/2085656644793398887/answer/2095621547994174907",
    isDemoEntry: false,
  },
  {
    id: "source-equity",
    title: "AI 有没有可能在十年内完全替代教师这个行业？",
    author: "李文卓宇",
    authorBadge: "知乎答主",
    kind: "知乎回答",
    excerpt:
      "学校不只是知识灌输的流水线，也是未成年人学习社会化、承受规则并与他人协作的复杂场域；只按知识效率评价会遗漏学校的功能。",
    publishedAt: "2026.10.12",
    voteUpCount: 389,
    note: "真实知乎回答。摘要根据检索返回内容压缩，完整内容请回到原回答。",
    url: "https://www.zhihu.com/question/6947040839/answer/2093015877797032819",
    isDemoEntry: false,
  },
  {
    id: "source-role",
    title: "AI 未来会部分或完全取代中小学教师吗？",
    author: "学爸林铁锤",
    authorBadge: "地质学话题优秀答主",
    kind: "知乎回答",
    excerpt:
      "一种更激进的判断认为，AI 可以承接标准化知识讲授，班主任则继续负责纪律与心理支持；这篇回答把“岗位替代”推到更具体的分工假设。",
    publishedAt: "2026.11.04",
    voteUpCount: 3,
    note: "真实知乎回答。该回答包含争议性设想，仅作为展厅中的一种立场保留。",
    url: "https://www.zhihu.com/question/661199186/answer/2101316735555081886",
    isDemoEntry: false,
  },
  {
    id: "source-assessment",
    title: "AI 或可替代任课教师，班级只需一个班主任？",
    author: "零度君",
    authorBadge: "科研话题优秀答主",
    kind: "知乎回答",
    excerpt:
      "信任 AI 的前提是具备校验其输出的能力，但受教育者往往还不具备这种能力。AI 教学因此不能绕开教师的专业判断与系统约束。",
    publishedAt: "2026.10.29",
    voteUpCount: 12,
    note: "真实知乎回答。摘要根据检索返回内容压缩，完整内容请回到原回答。",
    url: "https://www.zhihu.com/question/2085631807588753788/answer/2099040326946120759",
    isDemoEntry: false,
  },
  {
    id: "source-human-ai",
    title: "AI 或可替代任课教师，班级只需一个班主任？",
    author: "畅连研究社",
    authorBadge: "知乎答主",
    kind: "知乎回答",
    excerpt:
      "更合理的路径可能是人机协同：AI 负责标准化讲解、练习和反馈，教师负责教学设计、学习诊断、情感支持与价值引导。",
    publishedAt: "2026.11.09",
    voteUpCount: 1,
    note: "真实知乎回答。摘要根据检索返回内容压缩，完整内容请回到原回答。",
    url: "https://www.zhihu.com/question/2085631807588753788/answer/2103226509041444191",
    isDemoEntry: false,
  },
];

export const viewpoints: Viewpoint[] = [
  {
    id: "efficiency",
    title: "AI 能改善教学呈现，但尚不能稳定完成整堂课",
    shortTitle: "工作被重组",
    claim:
      "AI 可以生成交互式教学材料、个性化练习和多种解释路径，但真正可用的课堂仍要由教师把学生状态、教学目标和现场条件组织起来。",
    stance: "support",
    reason:
      "一线教师的实践显示，AI 已经能显著丰富课堂呈现；但从“生成内容”到“完成教学”，中间仍有大量依赖经验与判断的工作。",
    conditions:
      "前提是教师具备足够的教育经验来筛选内容、编码课堂条件并及时纠偏。",
    boundary:
      "提效不等于替代。任务被自动化，不代表承担任务的人也随之消失。",
    commonGround: "双方都承认教师的角色需要随技术环境重新定义。",
    sourceIds: ["source-work", "source-personalized"],
    dimensions: ["work", "learning"],
    position: { x: 208, y: 132 },
    tone: "blue",
  },
  {
    id: "relationship",
    title: "管理、关注与信任，是学习能够发生的条件",
    shortTitle: "关系不可替代",
    claim:
      "在低学龄和低分段教育中，教师的现场管理、持续关注和关系建立并不是知识讲授的附属品，而是让学生真正投入学习的前提。",
    stance: "oppose",
    reason:
      "优质资源并不会自动解决注意力、动机和现场约束问题。教师需要看见具体学生，并在现实中持续回应。",
    conditions:
      "这一判断在人格养成、价值教育、班级共同体和安全支持等场景中尤其成立。",
    boundary:
      "关系不可替代，并不等于 AI 无法辅助教师更好地理解和回应学生。",
    commonGround: "双方都认为人际连接是教育中不可被简化为效率的部分。",
    sourceIds: ["source-emotion", "source-role"],
    dimensions: ["relationship"],
    position: { x: 554, y: 106 },
    tone: "orange",
  },
  {
    id: "conditions",
    title: "先回答谁有能力校验 AI，再讨论它能教谁",
    shortTitle: "校验先于信任",
    claim:
      "相信 AI 答案的前提，是使用者有能力判断答案是否可靠。初学者往往还不具备这种能力，因此 AI 教学不能直接绕开教师。",
    stance: "conditional",
    reason:
      "能力越强的人越容易低估初学者的风险。教师之所以显得“会用 AI”，部分原因是他们已经有能力判断输出是否可用。",
    conditions:
      "适用判断取决于学习者已有的知识基础、校验能力和课程是否有清晰的边界。",
    boundary:
      "条件化并不回避争议，而是把抽象口号转化为可以验证的具体问题。",
    commonGround: "双方都依赖对教师职能的进一步拆分。",
    sourceIds: ["source-role", "source-assessment"],
    dimensions: ["work", "relationship", "learning"],
    position: { x: 390, y: 304 },
    tone: "green",
  },
  {
    id: "equity",
    title: "学校不只传递知识，也提供无法数据化的社会支持",
    shortTitle: "学校不可简化",
    claim:
      "如果只用知识传递效率评价学校，就会忽略它在社会化、规则学习、同伴协作和发现学生困境方面的作用。",
    stance: "neutral",
    reason:
      "学生的行为变化可能来自家庭、同伴或心理困境，单靠系统数据和标准化反馈很难判断真正原因。",
    conditions:
      "当教育目标只被定义为知识掌握时，学校的社会功能最容易被低估。",
    boundary:
      "“可能更公平”与“自然更公平”是两种完全不同的主张。",
    commonGround: "双方都把教师放在技术落地的关键位置。",
    sourceIds: ["source-equity", "source-personalized"],
    dimensions: ["equity", "learning"],
    position: { x: 150, y: 398 },
    tone: "red",
  },
  {
    id: "judgment",
    title: "教师需要从内容提供者变成 AI 输出的校验者",
    shortTitle: "判断仍在教师",
    claim:
      "当 AI 越来越多地进入备课与课堂，教师的核心能力会转向设定任务、判断输出、解释错误并承担最终责任。",
    stance: "oppose",
    reason:
      "模型可以快速给出候选方案，但无法自动判断它是否适合眼前这批学生，也无法替教师承担教育决策的后果。",
    conditions:
      "教师需要具备理解 AI 局限、识别偏见、校验事实和向学生解释判断依据的能力。",
    boundary:
      "这并不意味着教师永远正确，而是治理与责任不能交给黑箱。",
    commonGround: "双方都反对把课堂决策无条件交给自动化系统。",
    sourceIds: ["source-assessment", "source-role"],
    dimensions: ["learning", "relationship"],
    position: { x: 626, y: 342 },
    tone: "violet",
  },
  {
    id: "collaboration",
    title: "更现实的路径是“AI 因材施教，教师因人施教”",
    shortTitle: "走向人机协同",
    claim:
      "AI 适合承接标准化讲解、练习反馈和薄弱点分析；教师更适合组织讨论、理解情绪、处理困境并进行价值引导。",
    stance: "conditional",
    reason:
      "两者擅长的不是同一种问题。把教学拆成可自动化的任务与必须由人承担的关系和责任，才能设计稳定的协作流程。",
    conditions:
      "协作流程必须保留教师的人工确认环节，并公开数据来源和失败边界。",
    boundary:
      "人机协同不是折中口号，需要具体到每一项工作由谁发起、谁审核、谁负责。",
    commonGround: "双方都同意技术需要进入有约束、有责任的教学流程。",
    sourceIds: ["source-human-ai", "source-work"],
    dimensions: ["work", "relationship", "learning"],
    position: { x: 408, y: 478 },
    tone: "slate",
  },
];

export const relationMeta: Record<
  RelationType,
  { label: string; shortLabel: string }
> = {
  supports: { label: "支持", shortLabel: "支持" },
  challenges: { label: "质疑", shortLabel: "质疑" },
  supplements: { label: "补充", shortLabel: "补充" },
  condition_difference: { label: "前提不同", shortLabel: "前提" },
  scenario_difference: { label: "场景不同", shortLabel: "场景" },
};

export const viewEdges: ViewEdge[] = [
  {
    id: "edge-1",
    from: "efficiency",
    to: "collaboration",
    relation: "supplements",
  },
  {
    id: "edge-2",
    from: "relationship",
    to: "conditions",
    relation: "condition_difference",
  },
  {
    id: "edge-3",
    from: "efficiency",
    to: "relationship",
    relation: "challenges",
  },
  {
    id: "edge-4",
    from: "equity",
    to: "collaboration",
    relation: "scenario_difference",
  },
  {
    id: "edge-5",
    from: "judgment",
    to: "collaboration",
    relation: "supplements",
  },
  {
    id: "edge-6",
    from: "equity",
    to: "efficiency",
    relation: "challenges",
  },
  {
    id: "edge-7",
    from: "judgment",
    to: "conditions",
    relation: "supports",
  },
];

export const question = {
  id: "ai-teacher",
  slug: "ai-teacher",
  title: "AI 会取代教师吗？",
  eyebrow: "EXHIBITION 001",
  category: "教育 · 技术 · 未来职业",
  description:
    "从重复性教学、情感支持、个性化学习与教育公平出发，看见“取代”背后被混在一起的不同问题。",
  editorial:
    "这个问题表面上在讨论岗位，实际上在讨论教师究竟承担了哪些不可互换的工作。展厅不替你下结论，而是把分散的答案放到同一张坐标里。",
  lastVerified: "2026.11.10 19:59",
  demoSnapshot: "检索快照 S-2026-11-10",
  sourceCount: sources.length,
  viewCount: viewpoints.length,
};

export const exhibitionQueue = [
  {
    id: "ai-teacher",
    title: "AI 会取代教师吗？",
    description: "六个观点，正在重新划分“教书”和“育人”的边界。",
    category: "教育 · 技术",
    state: "正在展出",
    available: true,
    accent: "blue",
  },
  {
    id: "online-learning",
    title: "在线教育真正解决了什么？",
    description: "从资源可及性、学习自主性到新的数字鸿沟。",
    category: "学习 · 公平",
    state: "策展中",
    available: false,
    accent: "orange",
  },
  {
    id: "what-is-learning",
    title: "我们应该如何定义“学会”？",
    description: "成绩、迁移、兴趣与长期成长，能否被放进同一个答案。",
    category: "认知 · 评价",
    state: "策展中",
    available: false,
    accent: "green",
  },
];

export function getViewpoint(id: string) {
  return viewpoints.find((viewpoint) => viewpoint.id === id);
}

export function getSourcesFor(viewpoint: Viewpoint) {
  return viewpoint.sourceIds
    .map((sourceId) => sources.find((source) => source.id === sourceId))
    .filter((source): source is Source => Boolean(source));
}

export function getViewsForDimension(dimension: DimensionId) {
  if (dimension === "all") {
    return viewpoints;
  }

  return viewpoints.filter((viewpoint) =>
    viewpoint.dimensions.includes(dimension),
  );
}

export function getComparisonSummary(
  first: Viewpoint,
  second: Viewpoint,
) {
  return {
    commonGround:
      first.commonGround === second.commonGround
        ? first.commonGround
        : "两种观点都承认技术会改变教学，但对变化的边界和责任归属给出不同判断。",
    divergence: `${first.shortTitle}把判断重点放在“${first.reason.slice(
      0,
      34,
    )}…”；${second.shortTitle}则更关注“${second.reason.slice(
      0,
      34,
    )}…”。真正的分歧在于：教育中的哪些部分可以被任务化，哪些部分必须保留人的责任。`,
  };
}
