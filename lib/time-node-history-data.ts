import {
  deriveSourceSignals,
  deriveTopicSignals,
} from "./era-echo-data";
import type {
  ChronoNode,
  ChronoTimeline,
} from "./time-machine-timeline";
import {
  classifyQuestionDomain,
  type QuestionDomain,
} from "./question-domain";

export type VoiceAudience = "professional" | "public" | "institution";
export type ArchiveFormat = "answer" | "article" | "professional";
export type HistoryGapKind =
  | "ignored-condition"
  | "unanswered"
  | "follow-up"
  | "other-side";

export type TimeNodeVoice = {
  id: string;
  sourceId: string;
  title: string;
  lens: string;
  titleBasis: "摘要主题（AI整理）";
  excerptBasis: "来源公开内容摘要";
  analysisBasis: "系统主题归纳（未判定作者立场）";
  excerpt: string;
  author: string;
  authorRole: string;
  dateLabel: string;
  url: string;
  contentType: string;
  audience: VoiceAudience;
  audienceLabel: string;
  isCurrent: boolean;
  distanceLabel: string;
};

export type TimeNodeArchive = {
  id: string;
  sourceId: string;
  title: string;
  author: string;
  authorRole: string;
  dateLabel: string;
  format: ArchiveFormat;
  formatLabel: string;
  contentType: string;
  evidenceType: string;
  recordBasis: "来源公开内容摘要";
  analysisBasis: "系统阅读提示";
  url: string;
  isCurrent: boolean;
  recordedWhat: string;
  whyView: string;
  connectsTo: string[];
  voteUpCount?: number;
  commentCount?: number;
};

export type TimeNodeGap = {
  id: string;
  kind: HistoryGapKind;
  kindLabel: string;
  title: string;
  relation: string;
  question: string;
  why: string;
  evidenceIds: string[];
  evidenceSummary: string;
  missingEvidence: string;
  nextQuestion: string;
};

export type TimeNodeHistory = {
  scene: {
    title: string;
    dateLabel: string;
    author: string;
    summary: string;
    signals: string[];
    recordContext: string;
    evidenceScope: string;
    timeBasis: "来源发布时间";
    neighbors: Array<{
      id: string;
      title: string;
      dateLabel: string;
      direction: "此前" | "此后";
    }>;
  };
  voices: TimeNodeVoice[];
  voiceAudiences: Array<{
    id: VoiceAudience;
    label: string;
    count: number;
  }>;
  voiceWindowLabel: string;
  archives: TimeNodeArchive[];
  archiveFormats: Array<{
    id: ArchiveFormat;
    label: string;
    count: number;
  }>;
  gaps: TimeNodeGap[];
  coverage: {
    domainLabel: string;
    sourceType: string;
    evidenceType: string;
    voiceCount: number;
    archiveCount: number;
    answerCount: number;
    articleCount: number;
    professionalCount: number;
    institutionCount: number;
  };
};

type ViewpointRule = {
  pattern: RegExp;
  lens: string;
  title: string;
  domain: Exclude<QuestionDomain, "general">;
};

const viewpointRules: ViewpointRule[] = [
  {
    pattern: /(演化管理|适应性治疗|最大耐受|MTD|选择压|不追求杀光)/i,
    lens: "治疗策略",
    title: "治疗目标：控制癌症，而非一味追求“杀光”",
    domain: "oncology",
  },
  {
    pattern: /(细胞军队|癌症军队|残存.*部队|卷土重来)/,
    lens: "疾病进展",
    title: "癌症像一支会变异、转移的细胞军队",
    domain: "oncology",
  },
  {
    pattern: /(转移|扩散|播散)/,
    lens: "疾病进展",
    title: "转移与扩散：晚期治疗为何更难",
    domain: "oncology",
  },
  {
    pattern: /(异质性|不是一种|癌种|细胞多样性|不同癌)/,
    lens: "疾病异质性",
    title: "癌症不是一种病：异质性带来的治疗难题",
    domain: "oncology",
  },
  {
    pattern: /(自己的细胞|同源|细胞变坏|自己的身体)/,
    lens: "治疗边界",
    title: "癌细胞来自身体自身，治疗难以精准区分",
    domain: "oncology",
  },
  {
    pattern: /(中医|气血)/,
    lens: "替代解释",
    title: "从中医与身体状态出发解释癌症",
    domain: "oncology",
  },
  {
    pattern: /(环境|零件|代谢|系统失衡)/,
    lens: "身体环境",
    title: "把癌症放回身体环境，而非只修复“零件”",
    domain: "oncology",
  },
  {
    pattern: /(耐药|复发|进化|变异)/,
    lens: "复发与耐药",
    title: "复发和耐药：治疗为何难以一劳永逸",
    domain: "oncology",
  },
  {
    pattern: /(生存率|治愈率|治愈的概念|临床治愈|原位癌)/,
    lens: "治愈标准",
    title: "“生存率”与普通人理解的“治愈”并不相同",
    domain: "oncology",
  },
  {
    pattern: /(筛查|体检|早期发现|早筛|预防)/,
    lens: "预防与筛查",
    title: "从晚期治疗转向早期发现",
    domain: "oncology",
  },
  {
    pattern: /(患者|副作用|生活质量|痛苦|经济负担)/,
    lens: "患者处境",
    title: "患者承受的代价与治疗结果同样重要",
    domain: "oncology",
  },
  {
    pattern: /(现代医学|冰山一角|医学.*发达|尚未|未知)/,
    lens: "医学边界",
    title: "医学仍只理解了人体的一部分",
    domain: "oncology",
  },
  {
    pattern: /(学历|读研|研究生|硕士|考研)/,
    lens: "学历与门槛",
    title: "学历究竟是入场条件，还是能力证明",
    domain: "education-career",
  },
  {
    pattern: /(找工作|就业|求职|岗位|校招)/,
    lens: "就业与实践",
    title: "工作经验和职业入口如何改变选择",
    domain: "education-career",
  },
  {
    pattern: /(机会成本|收入|学费|生活费|时间成本)/,
    lens: "机会成本",
    title: "推迟工作的时间与收入如何计算",
    domain: "education-career",
  },
  {
    pattern: /(家庭|父母|家人|经济支持)/,
    lens: "家庭与资源",
    title: "家庭支持如何改变可选择的路径",
    domain: "education-career",
  },
  {
    pattern: /(风险|失败|落榜|后悔|试错)/,
    lens: "风险与试错",
    title: "一次选择能够承受多大的试错代价",
    domain: "education-career",
  },
];

const audienceLabels: Record<VoiceAudience, string> = {
  professional: "专业身份",
  public: "公开叙述",
  institution: "机构内容",
};

const archiveFormatLabels: Record<ArchiveFormat, string> = {
  answer: "问答记录",
  article: "长文档案",
  professional: "专业发言",
};

const questionDomainLabels: Record<QuestionDomain, string> = {
  oncology: "肿瘤与治疗",
  "academic-ai": "学术 AI 与核验",
  "education-career": "教育与职业选择",
  technology: "技术与工具",
  relationships: "关系与社会经验",
  consumption: "消费与选择",
  general: "通用问题",
};

const gapKindLabels: Record<HistoryGapKind, string> = {
  "ignored-condition": "被忽略的条件",
  unanswered: "尚未回答的问题",
  "follow-up": "观点的后续",
  "other-side": "历史的另一面",
};

function parseNodeDate(value: string) {
  const match = value.match(/(\d{4})[/.年-](\d{1,2})[/.月-](\d{1,2})/);
  if (!match) return null;

  return Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  );
}

function distanceLabel(distanceDays: number, isCurrent: boolean) {
  if (isCurrent) return "当前节点";
  if (distanceDays === 0) return "同日来源";
  return `相距 ${distanceDays} 天`;
}

function clipText(value: string, limit: number) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= limit) return normalized;
  return `${normalized.slice(0, limit).trimEnd()}…`;
}

function firstSentence(value: string) {
  return value
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[。！？!?])/u)[0] ?? value;
}

function uniqueById(nodes: ChronoNode[]) {
  return [...new Map(nodes.map((node) => [node.id, node])).values()];
}

function sourceType(timelineSource: ChronoTimeline["source"]) {
  if (timelineSource === "live") return "公开回答 · 实时检索";
  if (timelineSource === "curated") return "公开回答 · 策展快照";
  return "示例来源 · 非正式资料";
}

function evidenceType(timelineSource: ChronoTimeline["source"]) {
  return timelineSource === "demo" ? "示例数据" : "作者原始表达";
}

function authorRole(node: ChronoNode) {
  const badge = node.authorBadge?.trim();
  if (badge) return badge;
  if (node.contentType?.includes("文章")) return "专栏作者 · 身份未标注";
  return "公开回答者 · 身份未标注";
}

function voiceAudience(node: ChronoNode): VoiceAudience {
  const identity = `${node.author} ${node.authorBadge ?? ""}`;
  if (/(机构|官方|编辑部|媒体|日报|电视台|知乎健康)/.test(identity)) {
    return "institution";
  }
  if ((node.authorBadge ?? "").trim()) return "professional";
  return "public";
}

const domainSignals: Record<QuestionDomain, ReadonlySet<string>> = {
  oncology: new Set([
    "癌种与分期",
    "治疗策略",
    "患者处境",
    "机构回应",
    "检测与核验",
    "合规与规范",
  ]),
  "academic-ai": new Set([
    "AI使用边界",
    "论文与图像证据",
    "学术审查",
    "机构回应",
    "检测与核验",
    "合规与规范",
  ]),
  "education-career": new Set([
    "学历门槛",
    "机会成本",
    "实践经验",
    "就业方向",
    "个人动机",
    "家庭压力",
    "风险与试错",
  ]),
  technology: new Set([
    "AI使用边界",
    "平台推荐机制",
    "机构回应",
    "检测与核验",
    "合规与规范",
    "媒介环境",
  ]),
  relationships: new Set([
    "个人动机",
    "家庭压力",
    "风险与试错",
    "代际与群体差异",
    "媒介环境",
  ]),
  consumption: new Set([
    "消费与商业激励",
    "平台推荐机制",
    "审美标准",
    "代际与群体差异",
    "媒介环境",
    "风险与试错",
  ]),
  general: new Set([
    "机构回应",
    "检测与核验",
    "合规与规范",
    "代际与群体差异",
    "媒介环境",
  ]),
};

export function signalsForQuestionDomain(
  signals: string[],
  domain: QuestionDomain,
) {
  const allowed = domainSignals[domain];
  return signals.filter((signal) => allowed.has(signal));
}

function deriveViewpoint(node: ChronoNode, domain: QuestionDomain) {
  const text = `${node.title} ${node.excerpt}`;
  const rule = viewpointRules.find(
    (item) => item.domain === domain && item.pattern.test(text),
  );

  if (rule) {
    return {
      lens: rule.lens,
      title: rule.title,
    };
  }

  const signals = signalsForQuestionDomain(
    deriveSourceSignals(node),
    domain,
  );
  return {
    lens: signals[0] ?? "公开表达",
    title:
      signals.length > 0
        ? `${signals[0]}相关来源`
        : "来源摘要主题未稳定归类",
  };
}

export { deriveViewpoint };

function archiveFormat(node: ChronoNode): ArchiveFormat {
  if (node.contentType?.includes("文章")) return "article";
  if (voiceAudience(node) === "professional") return "professional";
  return "answer";
}

function buildGapEvidence(
  nodes: ChronoNode[],
  pattern: RegExp,
  fallbackIds: string[],
) {
  const matched = nodes.filter((node) =>
    pattern.test(`${node.title} ${node.excerpt}`),
  );
  const evidenceNodes = matched.length > 0
    ? matched.slice(0, 4)
    : nodes.filter((node) => fallbackIds.includes(node.id)).slice(0, 4);
  const evidenceIds = evidenceNodes.map((node) => node.id);

  return {
    evidenceIds,
    evidenceSummary:
      evidenceNodes.length > 0
        ? evidenceNodes
            .slice(0, 3)
            .map(
              (node) =>
                `${node.author}《${clipText(node.title, 40)}》（${node.dateLabel}）`,
            )
            .join("；")
        : "当前节点没有可直接关联的原文。",
  };
}

function buildCancerGaps(
  question: string,
  sourceNodes: ChronoNode[],
): TimeNodeGap[] {
  const fallbackIds = sourceNodes.slice(0, 4).map((node) => node.id);
  const conditionEvidence = buildGapEvidence(
    sourceNodes,
    /(癌种|异质性|转移|复发|不同癌)/,
    fallbackIds,
  );
  const treatmentEvidence = buildGapEvidence(
    sourceNodes,
    /(治疗|耐药|演化|最大耐受|MTD|控制)/i,
    fallbackIds,
  );
  const patientEvidence = buildGapEvidence(
    sourceNodes,
    /(患者|副作用|生活质量|医生|治疗)/,
    fallbackIds,
  );

  return [
    {
      id: "cancer-kinds",
      kind: "ignored-condition",
      kindLabel: gapKindLabels["ignored-condition"],
      title: "不同癌种是否被放在同一个“癌症”问题里讨论？",
      relation:
        "直接关联当前问题：讨论“癌症能否治愈”之前，需要先确认来源讨论的是哪一种癌、什么分期和哪类患者。",
      question:
        "肺癌、乳腺癌、血液肿瘤等疾病的分期、转移方式和治疗目标并不相同。把“癌症”当成单一疾病，容易掩盖这些差异。",
      why:
        "如果不先拆分癌种、分期与患者条件，就很难判断“为什么还没治愈”具体卡在哪一层。",
      ...conditionEvidence,
      missingEvidence:
        "缺少按癌种、分期、年龄、地区和治疗阶段拆分的真实生存数据与临床研究。",
      nextQuestion: `${question} 不同癌种的治疗目标和生存差异是什么？`,
    },
    {
      id: "cancer-treatment-goal",
      kind: "unanswered",
      kindLabel: gapKindLabels.unanswered,
      title: "治疗目标应追求最大化杀伤，还是长期控制？",
      relation:
        "直接关联当前问题：现有来源对“治愈”的期待，取决于治疗目标是清除肿瘤还是长期控制疾病。",
      question:
        "一部分来源强调彻底清除肿瘤，另一部分更关注耐药、复发与演化管理。两种目标在不同阶段可能并不矛盾。",
      why:
        "治疗目标会决定患者如何理解疗效，也会影响对副作用、生活质量和长期生存的权衡。",
      ...treatmentEvidence,
      missingEvidence:
        "缺少覆盖不同癌种、不同分期患者的前瞻性比较，以及长期生活质量与耐药结果。",
      nextQuestion: `${question} “控制癌症”和“治愈癌症”的差别是什么？`,
    },
    {
      id: "cancer-follow-up",
      kind: "follow-up",
      kindLabel: gapKindLabels["follow-up"],
      title: "这些近期判断后来得到验证了吗？",
      relation:
        "直接关联当前问题：当前检索得到的临床判断只代表发布时点，仍需核对之后是否出现研究或监管结果。",
      question:
        "当前来源集中在 2025—2026 年的公开回答和文章，页面尚不能证明其中的预测后来是否被临床结果支持。",
      why:
        "观点在提出时刻成立，不等于后来被验证。追踪后续研究、监管决定和真实患者结果，才能区分判断与事实。",
      evidenceIds: fallbackIds.slice(0, 3),
      evidenceSummary:
        `${sourceNodes.length} 条来源可回到原文，但没有覆盖发言之后的系统追踪。`,
      missingEvidence:
        "缺少后续临床试验、指南更新、监管审批、真实世界研究和患者的长期结果。",
      nextQuestion: `${question} 最近有哪些临床试验和新证据改变了答案？`,
    },
    {
      id: "cancer-patients",
      kind: "other-side",
      kindLabel: gapKindLabels["other-side"],
      title: "患者的生活质量与资源差异被完整看见了吗？",
      relation:
        "直接关联当前问题：患者、照护者和医疗资源差异会影响治疗能否实现，也会改变人们对“治愈”的判断。",
      question:
        "技术进展之外，副作用、费用、可及性和心理压力同样决定患者能否承受治疗，但这些条件在技术讨论中容易被压缩。",
      why:
        "如果只从科学机制讨论癌症，可能会忽略不同地区、收入和照护资源下的真实患者处境。",
      ...patientEvidence,
      missingEvidence:
        "缺少患者访谈、治疗费用、医疗可及性、副作用负担与照护者经历的原始资料。",
      nextQuestion: `${question} 患者的治疗费用、副作用和生活质量有哪些真实资料？`,
    },
  ];
}

function buildAcademicAiGaps(
  question: string,
  sourceNodes: ChronoNode[],
): TimeNodeGap[] {
  const fallbackIds = sourceNodes.slice(0, 4).map((node) => node.id);
  const dateOrderedNodes = [...sourceNodes].sort((left, right) => {
    const leftDate = parseNodeDate(left.dateLabel);
    const rightDate = parseNodeDate(right.dateLabel);
    if (leftDate === null || rightDate === null) return left.index - right.index;
    return leftDate - rightDate;
  });
  const latestIds = dateOrderedNodes
    .slice(-3)
    .map((node) => node.id);
  const firstDate = dateOrderedNodes[0]?.dateLabel ?? "当前节点";
  const lastDate =
    dateOrderedNodes[dateOrderedNodes.length - 1]?.dateLabel ?? firstDate;
  const boundaryEvidence = buildGapEvidence(
    sourceNodes,
    /(AI|人工智能|生成|图像|图片|修图|润色|语法检查|实验图)/i,
    fallbackIds,
  );
  const claimEvidence = buildGapEvidence(
    sourceNodes,
    /(论文|期刊|图片|图像|实验|文本|图注|数据|检测)/,
    fallbackIds,
  );
  const followUpEvidence = buildGapEvidence(
    sourceNodes,
    /(期刊|医院|大学|机构|基金|作者|回应|调查|撤稿|更正|声明)/,
    latestIds,
  );
  const stakeholderEvidence = buildGapEvidence(
    sourceNodes,
    /(作者|通讯作者|审稿|编辑|医院|大学|机构|期刊)/,
    [],
  );

  return [
    {
      id: "ai-use-boundary",
      kind: "ignored-condition",
      kindLabel: gapKindLabels["ignored-condition"],
      title: "AI 生成、AI 辅助处理与常规润色的边界是否被区分？",
      relation:
        "直接关联当前问题：只有先确认争议涉及整幅图像生成、局部修图、语言润色还是普通软件处理，责任判断才有共同前提。",
      question:
        `围绕“${question}”的现有来源已出现对 AI 使用边界和图像异常的讨论，但这些行为对应的工具、披露要求和责任并不相同。`,
      why:
        "把不同层级的 AI 使用合并成“论文由 AI 生成”，会放大结论；反过来忽略披露和核查义务，也会掩盖真正的问题。",
      ...boundaryEvidence,
      missingEvidence:
        "缺少论文原图与元数据、实验原始记录、图像处理日志，以及期刊在论文投稿时适用的 AI 与图像处理规定。",
      nextQuestion:
        `${question} AI生成、AI辅助修图、语言润色与常规图像处理应如何分别认定？`,
    },
    {
      id: "ai-paper-scope",
      kind: "unanswered",
      kindLabel: gapKindLabels.unanswered,
      title: "涉事论文中具体有哪些内容被质疑为 AI 生成？",
      relation:
        "直接关联当前问题：当前来源可以记录“图片或文本受到质疑”，但还不能替代对具体图表、段落和原始数据的逐项核对。",
      question:
        `现有来源覆盖了图片、实验呈现、写作或期刊流程等线索；是否每一条都指向 AI 生成，仍需回到论文原件和可复核材料逐项判断。`,
      why:
        "只有把怀疑落到具体位置和证据，才能区分格式错误、图像处理不当、写作不规范与学术不端。",
      ...claimEvidence,
      missingEvidence:
        "缺少论文全文与原始高分辨率图片、作者提供的原始数据、期刊审稿记录，以及独立图像或文本检测的方法和结果。",
      nextQuestion:
        `${question} 具体有哪些图表或文字被质疑，现有检测方法能否可靠确认？`,
    },
    {
      id: "ai-paper-follow-up",
      kind: "follow-up",
      kindLabel: gapKindLabels["follow-up"],
      title: "期刊、医院或资助机构是否已给出可核实的处理结果？",
      relation:
        "直接关联当前问题：本次可回查来源覆盖的时间范围是 "
        + `${firstDate}—${lastDate}，但这些公开表达不能代替正式调查、勘误或撤稿记录。`,
      question:
        "当前页面停在已检索到的公开讨论上；本次检索尚未形成一份完整的机构回应、调查结论与期刊处置时间线。",
      why:
        "后续处理是事实链的一部分。没有正式文件时，只能写“暂无可核实进展”，不能根据讨论热度推定调查已经完成。",
      ...followUpEvidence,
      missingEvidence:
        "缺少期刊勘误或撤稿页面、医院和资助机构的正式通报、作者回应，以及能够相互印证的处理时间线。",
      nextQuestion:
        `${question} 期刊、所在机构、资助方和作者后来分别发布了哪些正式回应或处置结果？`,
    },
    {
      id: "ai-paper-stakeholders",
      kind: "other-side",
      kindLabel: gapKindLabels["other-side"],
      title: "作者、审稿人与期刊编辑的视角是否都有公开材料？",
      relation:
        "直接关联当前问题：论文从投稿到发表要经过作者、同行评审、编辑和机构管理多个环节，不能把责任只归于一个角色。",
      question:
        "当前可回查来源记录了网络讨论和公开评论；在缺少直接材料时，作者、审稿人、编辑和科研管理部门只能作为待核实的相关方，不能替他们补写立场。",
      why:
        "不同参与者掌握的材料不同。把每一环的公开记录补齐，才能判断是工具披露、图像核查、同行评审还是机构监督出现了缺口。",
      ...stakeholderEvidence,
      missingEvidence:
        "缺少论文作者、通讯作者、审稿人、期刊编辑、医院科研管理部门和资助机构围绕该论文的公开说明与流程记录。",
      nextQuestion:
        `${question} 作者、审稿人、期刊编辑和研究机构分别掌握哪些可公开核验的材料？`,
    },
  ];
}

function buildGenericGaps({
  topic,
  sourceNodes,
  signals,
  voices,
}: {
  topic: string;
  sourceNodes: ChronoNode[];
  signals: string[];
  voices: TimeNodeVoice[];
}): TimeNodeGap[] {
  const fallbackIds = sourceNodes.slice(0, 4).map((node) => node.id);
  const dateOrderedNodes = [...sourceNodes].sort((left, right) => {
    const leftDate = parseNodeDate(left.dateLabel);
    const rightDate = parseNodeDate(right.dateLabel);
    if (leftDate === null || rightDate === null) return left.index - right.index;
    return leftDate - rightDate;
  });
  const firstDate = dateOrderedNodes[0]?.dateLabel ?? "当前节点";
  const lastDate =
    dateOrderedNodes[dateOrderedNodes.length - 1]?.dateLabel ?? firstDate;
  const latestIds = dateOrderedNodes
    .slice(-3)
    .map((node) => node.id);
  const focusTitle = clipText(topic, 32);
  const sourceAuthors = [
    ...new Set(voices.map((voice) => voice.author).filter(Boolean)),
  ].slice(0, 3);
  const conditionEvidence = buildGapEvidence(
    sourceNodes,
    new RegExp(
      signals.length > 0
        ? signals.map((signal) => signal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")
        : "尚无",
    ),
    fallbackIds,
  );
  const verificationEvidence = buildGapEvidence(
    sourceNodes,
    /(数据|研究|报告|调查|统计|原始|证据|检测)/,
    fallbackIds,
  );
  const followUpEvidence = buildGapEvidence(
    sourceNodes,
    /(回应|调查|处理|结果|后续|更新|更正|撤稿|通报|声明)/,
    latestIds,
  );

  return [
    {
      id: "conditions",
      kind: "ignored-condition",
      kindLabel: gapKindLabels["ignored-condition"],
      title:
        signals.length > 0
          ? `${signals.slice(0, 2).join("、")}是否被放在同一条件下比较？`
          : `“${focusTitle}”中的前提条件是否被说明清楚？`,
      relation:
        `直接关联当前问题：现有来源围绕“${topic}”展开，`
        + (signals.length > 0
          ? `并出现${signals.slice(0, 2).join("、")}等分析条件。`
          : "但来源标题和摘要没有给出稳定的一致性分类；"),
      question:
        signals.length > 0
          ? `当前来源同时涉及${signals.slice(0, 4).join("、")}，但未必分别说明对象、时间窗口、判断标准和适用限制。`
          : `围绕“${topic}”的不同判断没有清楚说明各自适用的对象、时间和条件。`,
      why:
        "同一句话放在不同条件下可能得到相反结论。先找出当前话题中的关键条件和限制，才能判断观点是否真的冲突。",
      ...conditionEvidence,
      missingEvidence:
        `缺少围绕“${focusTitle}”分别按对象、地点、时间和判断标准拆分的可比资料。`,
      nextQuestion:
        `${topic} 有哪些前提、对象和时间条件未被现有来源区分？`,
    },
    {
      id: "unanswered",
      kind: "unanswered",
      kindLabel: gapKindLabels.unanswered,
      title: `“${focusTitle}”中的判断还缺哪些独立证据？`,
      relation:
        "直接关联当前问题：现有回答可以说明作者如何判断，但不能自动证明事件过程、因果关系或调查结果。",
      question:
        `当前来源已经提出与“${topic}”相关的判断，但仍需确认哪些关键事实有原始材料支持，哪些只是作者解释。`,
      why:
        "把个人经验和解释性判断当成已验证事实，会让后续讨论失去可校正的基础。",
      ...verificationEvidence,
      missingEvidence:
        "缺少与当前话题直接对应的原始文件、正式记录、独立调查或其他可交叉验证的材料。",
      nextQuestion:
        `${topic} 哪些核心事实可以由原始材料独立确认？`,
    },
    {
      id: "follow-up",
      kind: "follow-up",
      kindLabel: gapKindLabels["follow-up"],
      title: `本次检索到 ${lastDate}，之后是否出现可核实的后续？`,
      relation:
        `直接关联当前问题：当前来源覆盖 ${firstDate}—${lastDate}，`
        + "页面只能呈现这段时间内检索到的公开表达。",
      question:
        "本次检索尚未纳入晚于当前来源时间点的正式回应、调查结果、更正、撤稿或其他处理记录；没有查到时应明确显示暂无可核实进展。",
      why:
        "观点的价值不仅在于当时说了什么，也在于后续证据是否支持它。",
      ...followUpEvidence,
      missingEvidence:
        `缺少 ${lastDate} 之后与“${topic}”直接相关的正式回应、调查结论、结果数据或文件更新。`,
      nextQuestion:
        `${topic} 在现有来源之后出现了哪些可核实的回应、调查或结果变化？`,
    },
    {
      id: "other-side",
      kind: "other-side",
      kindLabel: gapKindLabels["other-side"],
      title:
        sourceAuthors.length > 0
          ? `除 ${sourceAuthors.join("、")} 外，哪些直接相关方仍缺少材料？`
          : "哪些直接相关方仍缺少公开材料？",
      relation:
        "直接关联当前问题：现有材料只代表能够公开发言的来源，不能覆盖所有当事人、机构或受影响群体。",
      question:
        sourceAuthors.length > 0
          ? `当前可回查来源包括 ${sourceAuthors.join("、")}；这只能说明这些公开表达存在，不能代替其他直接相关方的记录。`
          : "当前可检索来源主要来自公开发言者，尚未充分覆盖其他直接相关方。",
      why:
        "如果只看到已经公开发言的人，讨论会显得比实际更统一，也容易遗漏掌握关键材料的一方。",
      evidenceIds: [],
      evidenceSummary:
        "当前资料没有提供可直接验证的其他相关方记录。",
      missingEvidence:
        "缺少与当前话题直接相关的当事人、机构、受影响群体或一线工作人员公开材料。",
      nextQuestion:
        `${topic} 还有哪些直接相关但尚未留下公开材料的角色？`,
    },
  ];
}

export function buildTimeNodeHistory({
  node,
  nodes,
  referenceNodes,
  question,
  timelineSource,
}: {
  node: ChronoNode;
  nodes: ChronoNode[];
  referenceNodes: ChronoNode[];
  question?: string;
  timelineSource: ChronoTimeline["source"];
}): TimeNodeHistory {
  const currentDate = parseNodeDate(node.dateLabel);
  const chronologicalNodes = [...nodes].sort((left, right) => {
    const leftDate = parseNodeDate(left.dateLabel);
    const rightDate = parseNodeDate(right.dateLabel);
    if (leftDate === null || rightDate === null) {
      return left.index - right.index;
    }
    return leftDate - rightDate;
  });
  const sourceNodes = uniqueById([...referenceNodes, node]).sort(
    (left, right) => {
      const leftDate = parseNodeDate(left.dateLabel);
      const rightDate = parseNodeDate(right.dateLabel);
      if (leftDate === null || rightDate === null) {
        return left.index - right.index;
      }
      return leftDate - rightDate;
    },
  );
  const distanceBySource = new Map(
    sourceNodes.map((item) => {
      const itemDate = parseNodeDate(item.dateLabel);
      return [
        item.id,
        currentDate !== null && itemDate !== null
          ? Math.round(Math.abs(itemDate - currentDate) / 86_400_000)
          : 0,
      ];
    }),
  );
  const rankedSourceNodes = [...sourceNodes].sort(
    (left, right) =>
      (distanceBySource.get(left.id) ?? 0) -
      (distanceBySource.get(right.id) ?? 0),
  );
  const voiceSourceNodes = rankedSourceNodes.slice(0, 8);
  const topic =
    question?.trim() ||
    node.questionTitle?.trim() ||
    node.title;
  const domain = classifyQuestionDomain(topic);
  const currentPosition = chronologicalNodes.findIndex(
    (item) => item.id === node.id,
  );
  const previous = currentPosition > 0
    ? chronologicalNodes[currentPosition - 1]
    : null;
  const next = currentPosition >= 0 &&
    currentPosition < chronologicalNodes.length - 1
    ? chronologicalNodes[currentPosition + 1]
    : null;
  const neighbors = [
    previous
      ? {
          id: previous.id,
          title: previous.title,
          dateLabel: previous.dateLabel,
          direction: "此前" as const,
        }
      : null,
    next
      ? {
          id: next.id,
          title: next.title,
          dateLabel: next.dateLabel,
          direction: "此后" as const,
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));
  const signals = signalsForQuestionDomain(
    deriveSourceSignals(node),
    domain,
  );
  const titleCounts = new Map<string, number>();
  const voices = voiceSourceNodes.map((item): TimeNodeVoice => {
    const distance = distanceBySource.get(item.id) ?? 0;
    const audience = voiceAudience(item);
    const viewpoint = deriveViewpoint(item, domain);
    const titleCount = titleCounts.get(viewpoint.title) ?? 0;
    titleCounts.set(viewpoint.title, titleCount + 1);
    const title =
      titleCount === 0
        ? viewpoint.title
        : `${viewpoint.title}｜来源 ${item.index + 1}`;

    return {
      id: item.id,
      sourceId: item.id,
      title,
      lens: viewpoint.lens,
      titleBasis: "摘要主题（AI整理）",
      excerptBasis: "来源公开内容摘要",
      analysisBasis: "系统主题归纳（未判定作者立场）",
      excerpt: item.excerpt,
      author: item.author,
      authorRole: authorRole(item),
      dateLabel: item.dateLabel,
      url: item.url,
      contentType: item.contentType ?? "知乎内容",
      audience,
      audienceLabel: audienceLabels[audience],
      isCurrent: item.id === node.id,
      distanceLabel: distanceLabel(distance, item.id === node.id),
    };
  });
  const voiceAudiences = (
    Object.keys(audienceLabels) as VoiceAudience[]
  ).map((id) => ({
    id,
    label: audienceLabels[id],
    count: voices.filter((voice) => voice.audience === id).length,
  }));
  const archiveSourceType = sourceType(timelineSource);
  const archiveEvidenceType = evidenceType(timelineSource);
  const archives = rankedSourceNodes.map((item): TimeNodeArchive => {
    const format = archiveFormat(item);
    const viewpoint = deriveViewpoint(item, domain);
    const connectsTo = voices
      .filter((voice) => voice.lens === viewpoint.lens)
      .slice(0, 4)
      .map((voice) => voice.sourceId);

    return {
      id: item.id,
      sourceId: item.id,
      title: item.title,
      author: item.author,
      authorRole: authorRole(item),
      dateLabel: item.dateLabel,
      format,
      formatLabel: archiveFormatLabels[format],
      contentType: item.contentType ?? "知乎内容",
      evidenceType: archiveEvidenceType,
      recordBasis: "来源公开内容摘要",
      analysisBasis: "系统阅读提示",
      url: item.url,
      isCurrent: item.id === node.id,
      recordedWhat: clipText(firstSentence(item.excerpt), 170),
      whyView:
        `可用它核对“${viewpoint.lens}”这一判断在原文中如何展开，以及作者是否给出了适用条件。`,
      connectsTo,
      voteUpCount: item.voteUpCount,
      commentCount: item.commentCount,
    };
  });
  const archiveFormats = (
    Object.keys(archiveFormatLabels) as ArchiveFormat[]
  ).map((id) => ({
    id,
    label: archiveFormatLabels[id],
    count: archives.filter((archive) => archive.format === id).length,
  }));
  const topicSignals = new Set<string>(
    signalsForQuestionDomain(deriveTopicSignals(topic), domain),
  );
  const signalCounts = new Map<string, number>();
  for (const source of voiceSourceNodes) {
    for (const signal of signalsForQuestionDomain(
      deriveSourceSignals(source),
      domain,
    )) {
      signalCounts.set(signal, (signalCounts.get(signal) ?? 0) + 1);
    }
  }
  const combinedSignals = [...signalCounts.entries()]
    .filter(([signal, count]) => count >= 2 || topicSignals.has(signal))
    .sort((left, right) => {
      const topicDiff =
        Number(topicSignals.has(right[0])) -
        Number(topicSignals.has(left[0]));
      return topicDiff || right[1] - left[1];
    })
    .map(([signal]) => signal)
    .slice(0, 6);
  const gaps = domain === "academic-ai"
    ? buildAcademicAiGaps(topic, voiceSourceNodes)
    : domain === "oncology"
      ? buildCancerGaps(topic, voiceSourceNodes)
      : buildGenericGaps({
          topic,
          sourceNodes: voiceSourceNodes,
          signals: combinedSignals,
          voices,
        });
  const dateOrderedVoices = [...voiceSourceNodes].sort((left, right) => {
    const leftDate = parseNodeDate(left.dateLabel);
    const rightDate = parseNodeDate(right.dateLabel);
    if (leftDate === null || rightDate === null) return left.index - right.index;
    return leftDate - rightDate;
  });
  const firstDate = dateOrderedVoices[0]?.dateLabel ?? node.dateLabel;
  const lastDate =
    dateOrderedVoices[dateOrderedVoices.length - 1]?.dateLabel ??
    node.dateLabel;

  return {
    scene: {
      title: node.title,
      dateLabel: node.dateLabel,
      author: node.author,
      summary: node.excerpt,
      signals,
      recordContext:
        "当前时间节点记录的是一条公开发布内容，日期为来源发布时间，而不是已经核验的事件发生时间。",
      evidenceScope:
        "可确认：作者、来源发布时间、公开发言与原文入口。不可确认：事件实际发生时间、地点、完整社会背景及其对全体人群的影响。",
      timeBasis: "来源发布时间",
      neighbors,
    },
    voices,
    voiceAudiences,
    voiceWindowLabel:
      `${firstDate} — ${lastDate} · ${voices.length} 条可回查来源`,
    archives,
    archiveFormats,
    gaps,
    coverage: {
      domainLabel: questionDomainLabels[domain],
      sourceType: archiveSourceType,
      evidenceType: archiveEvidenceType,
      voiceCount: voices.length,
      archiveCount: archives.length,
      answerCount: voices.filter((voice) => voice.contentType.includes("回答"))
        .length,
      articleCount: voices.filter((voice) => voice.contentType.includes("文章"))
        .length,
      professionalCount: voices.filter(
        (voice) => voice.audience === "professional",
      ).length,
      institutionCount: voices.filter(
        (voice) => voice.audience === "institution",
      ).length,
    },
  };
}
