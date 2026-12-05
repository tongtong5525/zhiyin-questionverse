import {
  buildTimeNodeHistory,
  type TimeNodeGap,
  type TimeNodeHistory,
  type TimeNodeVoice,
} from "./time-node-history-data";
import type {
  ChronoNode,
  ChronoTimeline,
} from "./time-machine-timeline";
import {
  categoryIsRelevantToQuestion,
  classifyQuestionDomain,
  extractQuestionAnchors,
  sourceHasCategoryExpression,
  sourceMatchesQuestion,
  type FactorSemanticCategory,
  type QuestionDomain,
} from "./question-domain";

export type JourneyFactorCategory =
  | "direct"
  | "mechanism"
  | "technology"
  | "institution"
  | "environment"
  | "responsibility"
  | "evidence";

export type JourneyFactorTone =
  | "gold"
  | "blue"
  | "violet"
  | "jade"
  | "rose"
  | "ice";

export type JourneyFactorShape =
  | "core"
  | "cluster"
  | "circuit"
  | "layers"
  | "star"
  | "grid";

export type JourneyFactor = {
  id: string;
  title: string;
  eyebrow: string;
  category: JourneyFactorCategory;
  categoryLabel: string;
  tone: JourneyFactorTone;
  shape: JourneyFactorShape;
  x: number;
  y: number;
  summary: string;
  definition: string;
  mechanism: string;
  consequence: string;
  evidence: string;
  evidenceIds: string[];
  evidenceStatus:
    | "source-explanation"
    | "multi-source-mention"
    | "independent-support"
    | "pending"
    | "insufficient";
  statusLabel: string;
  related: string[];
  question: string;
  caution: string;
};

export type JourneyFactorRelation = {
  id: string;
  from: string;
  to: string;
  title: string;
  kind: "shared-evidence" | "possible-link";
  relationType: string;
  explanation: string;
  mechanism: string;
  evidence: string;
  evidenceIds: string[];
  limitations: string;
  caution: string;
};

export type JourneyViewpointStance =
  | "affirming"
  | "critical"
  | "conditional"
  | "descriptive"
  | "uncertain";

export type JourneyViewpoint = {
  id: string;
  sourceId: string;
  title: string;
  lens: string;
  excerpt: string;
  fullExcerpt: string;
  author: string;
  authorRole: string;
  dateLabel: string;
  contentType: string;
  sourceTitle: string;
  sourceUrl: string;
  stance: JourneyViewpointStance;
  stanceLabel: string;
  expressionBasis: "来源公开内容摘要";
  analysisBasis: "系统主题归纳（未判定立场）";
  tags: string[];
  distanceLabel: string;
};

export type JourneyCollisionAnalysis = {
  type: "different-focus" | "shared-focus";
  typeLabel: string;
  sharedTags: string[];
  sharedBasis: string;
  coreDivergence: string;
  evidenceComparison: string;
  stanceDifference: string;
  limitations: string;
  caution: string;
};

export type JourneyGap = TimeNodeGap;

export type LiveJourneyModel = {
  question: string;
  sourceLabel: string;
  source: ChronoTimeline["source"];
  retrievedAt?: string;
  sources: JourneySource[];
  timeline: ChronoTimeline;
  history: TimeNodeHistory;
  factors: JourneyFactor[];
  factorRelations: JourneyFactorRelation[];
  viewpoints: JourneyViewpoint[];
  gaps: JourneyGap[];
  keyFindings: string[];
  newUnderstandings: string[];
};

export type JourneySource = {
  id: string;
  title: string;
  author: string;
  authorRole: string;
  dateLabel: string;
  contentType: string;
  excerpt: string;
  fullExcerpt: string;
  url: string;
};

type FactorRule = {
  category: Exclude<JourneyFactorCategory, "mechanism">;
  label: string;
  eyebrow: string;
  domains?: readonly QuestionDomain[];
  pattern?: RegExp;
  evidencePattern?: RegExp;
  definition: string;
  mechanism: string;
};

const factorRules: FactorRule[] = [
  {
    category: "direct",
    label: "直接相关情境与触发条件",
    eyebrow: "直接因素",
    definition:
      "优先梳理当前检索材料直接描述的情境、质疑或变化，而不是从主题名称推导一个泛化原因，也不假设它们已经构成历史事件。",
    mechanism:
      "这些材料决定了讨论从什么事实出发，也限定了后续观点能够引用的事件范围。",
  },
  {
    category: "environment",
    label: "注意力、情绪与学习环境",
    eyebrow: "学习环境",
    domains: ["education-career"],
    pattern:
      /(注意力|专注力|专注|分心|干扰|情绪|焦虑|压力|睡眠|家庭氛围|学习环境|拖延|效率)/,
    evidencePattern:
      /(?:注意力|专注力|专注|分心|干扰|情绪|焦虑|压力|睡眠|家庭氛围|学习环境|拖延|效率)[^。！？]{0,100}(?:影响|导致|造成|削弱|降低|提高|改变|消耗|分散|干扰|形成|带来|加剧)/,
    definition:
      "来源把注意力、情绪、作息或周边环境与学习效果联系起来，说明投入时间并不等于有效学习。",
    mechanism:
      "注意力被反复打断、情绪压力过高或作息不足时，同样的学习时长可能只换来更低的信息加工效率。",
  },
  {
    category: "evidence",
    label: "学习方法与反馈质量",
    eyebrow: "方法因素",
    domains: ["education-career"],
    pattern:
      /(学习方法|方法|刷题|错题|复盘|总结|提问|深度思考|理解|知识漏洞|反馈|练习|输出|费曼)/,
    evidencePattern:
      /(?:学习方法|方法|刷题|错题|复盘|总结|提问|深度思考|理解|知识漏洞|反馈|练习|输出|费曼)[^。！？]{0,100}(?:影响|决定|导致|造成|帮助|提高|提升|降低|暴露|填补|改善|调整|形成|依赖|缺少|不足)/,
    definition:
      "来源讨论学习、练习和复盘方式，强调是否理解、能否独立完成以及是否获得有效反馈会改变结果。",
    mechanism:
      "反复阅读和机械抄写可能带来熟悉感，却没有完成提取、纠错和独立输出，因此容易形成低水平勤奋。",
  },
  {
    category: "responsibility",
    label: "目标、动机与自主性",
    eyebrow: "动机因素",
    domains: ["education-career"],
    pattern:
      /(自主|主动|主体性|动机|目标|习惯|自律|执行|信心|挫败|兴趣|意愿)/,
    evidencePattern:
      /(?:自主|主动|主体性|动机|目标|习惯|自律|执行|信心|挫败|兴趣|意愿)[^。！？]{0,100}(?:影响|决定|导致|造成|削弱|降低|提高|改变|推动|形成|依赖|缺少|不足)/,
    definition:
      "来源把目标设置、主动性、信心或持续性纳入解释，说明外部要求转化为稳定行动仍需个人动机与自主调节。",
    mechanism:
      "目标过于笼统、长期缺少正反馈或害怕出错时，学生可能只完成表面任务，难以持续修正真正薄弱的部分。",
  },
  {
    category: "technology",
    label: "技术、工具与能力边界",
    eyebrow: "技术因素",
    pattern: /(AI|人工智能|生成式|大模型|算法|模型|技术|工具|平台|系统|软件|图像|自动化|数据|代码|编程|编译|Lean|形式化|算力)/i,
    definition:
      "来源中涉及的技术、工具及其能力与限制，可能改变事件的发生方式和判断标准。",
    mechanism:
      "技术因素可能扩大可执行行为的范围，也可能让检测、核验和责任归属变得更复杂。",
  },
  {
    category: "institution",
    label: "制度、规则与流程",
    eyebrow: "制度因素",
    pattern: /(制度|政策|规定|规范|规则|流程|监管|审查|评审|审核|期刊|医院|学校|机构|管理|伦理|披露|资格|招聘|考试|数学界|学术共同体|审阅|复核)/,
    definition:
      "来源提到的规则、准入条件、审查流程和组织管理方式，可能构成事件发生的外部约束。",
    mechanism:
      "规则决定谁能行动、何时需要核验、出现问题时由谁处理，也会改变责任边界。",
  },
  {
    category: "environment",
    label: "行业、舆论与时代背景",
    eyebrow: "环境因素",
    pattern: /(行业|市场|竞争|社会|舆论|时代|趋势|环境|压力|需求|资源|生态|公众|传播|开源|协作|社区|全球|GitHub|研究社区|独立开发者)/i,
    definition:
      "事件所处的行业环境、舆论传播、资源条件与时代背景，可能放大或抑制某些行为。",
    mechanism:
      "环境会改变行为的收益、风险和被看见的概率，但环境同时出现不等于已经证明因果关系。",
  },
  {
    category: "responsibility",
    label: "参与者、角色与责任",
    eyebrow: "责任因素",
    pattern: /(作者|编辑|审稿|当事人|平台|企业|医院|大学|机构|责任|参与者|研究者|基金|资助|个人|家庭|学生|求职者|研究员|团队|开发者|贡献者|维护者|数学界)/,
    definition:
      "与事件直接相关的行动者及其职责，可能影响信息生产、审查、发布与后续处理。",
    mechanism:
      "不同角色掌握的材料和决策权限不同，把角色混在一起会让责任判断失去具体对象。",
  },
  {
    category: "evidence",
    label: "证据、数据与核验条件",
    eyebrow: "证据条件",
    pattern: /(证据|数据|图片|图像|检测|调查|回应|声明|报告|记录|原文|论文|实验|核验|证明|定理|代码|仓库|验证)/,
    definition:
      "当前判断依赖哪些原始材料、核验方法及其可靠性，直接决定哪些解释仍只是假设。",
    mechanism:
      "原始材料越完整，越能区分事实、解释与推测；检测手段本身的误差也会改变结论。",
  },
  {
    category: "environment",
    label: "市场分工与生活服务替代",
    eyebrow: "市场因素",
    pattern: /(市场|平台|服务|外卖|家政|借贷|招聘|商品化|市场化)/,
    evidencePattern:
      /(?:市场|平台|服务|外卖|家政|借贷|招聘|商品化|市场化)[^。！？]{0,100}(?:接管|替代|解决|压缩|满足|提供|改变|减少|取代|退出)/,
    definition:
      "市场化服务接管部分互助功能后，人与熟人之间对彼此的需要减少，关系维系的社会场景也随之改变。",
    mechanism:
      "当修东西、找工作、照看孩子等事务可以由平台或服务完成时，人情不再是完成这些事情的必要条件。",
  },
  {
    category: "environment",
    label: "人口流动与城市社区",
    eyebrow: "流动因素",
    pattern: /(人口|流动|搬迁|搬家|城市|邻里|社区|熟人社会|陌生人|商品房)/,
    evidencePattern:
      /(?:人口|流动|搬迁|搬家|城市|邻里|社区|熟人社会|陌生人|商品房)[^。！？]{0,100}(?:打散|搬走|流动|疏离|陌生|减少|失去|变淡|独立)/,
    definition:
      "人口流动和居住方式变化会缩短熟人关系的持续时间，使邻里从长期互助关系变为低频率接触。",
    mechanism:
      "搬家、换城市和频繁更换工作会减少重复互动，使关系投入更难获得长期回报。",
  },
  {
    category: "technology",
    label: "数字媒介与线上社交",
    eyebrow: "媒介因素",
    pattern: /(手机|算法|短视频|直播|数字娱乐|线上|社交平台|网络)/,
    evidencePattern:
      /(?:手机|算法|短视频|直播|数字娱乐|线上|社交平台|网络)[^。！？]{0,100}(?:替代|填满|减少|疏离|社交|点赞|交流|消化)/,
    definition:
      "数字媒介改变了娱乐、倾诉和社交的时间分配，线上互动可能替代部分面对面交流。",
    mechanism:
      "即时内容更容易填满碎片时间，低成本线上互动也可能降低主动维系线下关系的频率。",
  },
  {
    category: "responsibility",
    label: "个人边界与关系投入",
    eyebrow: "关系成本",
    pattern: /(个人|自己|情感|信任|关系|邻居|朋友|维系|边界|精力)/,
    evidencePattern:
      /(?:个人|自己|情感|信任|关系|邻居|朋友|维系|边界|精力)[^。！？]{0,100}(?:投入|维系|成本|边界|减少|顾虑|负担|疏离|变淡)/,
    definition:
      "个体对隐私、边界和关系成本的选择，会改变人们愿意投入多少时间和情感。",
    mechanism:
      "当关系被理解为需要持续投入且可能带来负担时，人们会更谨慎地选择维持哪些联系。",
  },
];

const categoryLabels: Record<JourneyFactorCategory, string> = {
  direct: "直接因素",
  mechanism: "机制因素",
  technology: "技术因素",
  institution: "制度因素",
  environment: "环境因素",
  responsibility: "责任因素",
  evidence: "证据条件",
};

const factorTones: JourneyFactorTone[] = [
  "gold",
  "blue",
  "violet",
  "jade",
  "rose",
  "ice",
];

const factorShapes: JourneyFactorShape[] = [
  "core",
  "cluster",
  "circuit",
  "layers",
  "star",
  "grid",
];

const factorPositions = [
  { x: 50, y: 16 },
  { x: 78, y: 29 },
  { x: 84, y: 64 },
  { x: 62, y: 76 },
  { x: 28, y: 76 },
  { x: 15, y: 50 },
];

const viewpointTagRules = [
  {
    label: "师生互动与育人",
    pattern: /(教师|老师|学生|课堂|师生|互动|陪伴|情绪|温度|关系|现实世界)/,
    domains: ["technology"],
  },
  {
    label: "知识传授与个性化",
    pattern: /(知识|讲解|资源|个性化|教学|辅导|反馈|课程|学习者)/,
    domains: ["technology"],
  },
  {
    label: "学习动机与自主性",
    pattern: /(学习|动机|自主|思考|能力验证|提问|理解)/,
    domains: ["technology"],
  },
  {
    label: "职业角色与责任",
    pattern: /(职业|责任|岗位|教师|老师|学校|班主任)/,
    domains: ["technology"],
  },
  {
    label: "AI 使用边界",
    pattern: /(AI|人工智能|生成式|大模型|工具|生成)/i,
    domains: ["technology", "academic-ai"],
  },
  {
    label: "论文与图像证据",
    pattern: /(论文|期刊|图片|图像|实验|数据|检测)/,
    domains: ["academic-ai"],
  },
  {
    label: "制度与审查流程",
    pattern: /(制度|规定|规范|审稿|评审|调查|撤稿|期刊|机构)/,
    domains: ["academic-ai", "oncology", "education-career", "technology"],
  },
  {
    label: "作者与责任",
    pattern: /(作者|编辑|审稿|医院|大学|机构|责任|当事人)/,
    domains: ["academic-ai", "oncology"],
  },
  {
    label: "经济与机会成本",
    pattern: /(成本|收入|学费|生活|经济|机会)/,
    domains: ["education-career", "consumption"],
  },
  {
    label: "就业与行业环境",
    pattern: /(就业|工作|岗位|招聘|行业|市场|校招)/,
    domains: ["education-career"],
  },
  {
    label: "学历与资格",
    pattern: /(学历|硕士|研究生|资格|门槛|考试)/,
    domains: ["education-career"],
  },
  {
    label: "个人目标与选择",
    pattern: /(目标|兴趣|选择|方向|风险|动机|迷茫)/,
    domains: [
      "oncology",
      "academic-ai",
      "education-career",
      "technology",
      "relationships",
      "consumption",
      "general",
    ],
  },
] as const;

const causalLanguage = /(导致|造成|因为|由于|源于|原因|引发|使得|根源)/;

function clipText(value: string, limit: number) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= limit) return normalized;
  return `${normalized.slice(0, limit).trimEnd()}…`;
}

function sourceFromNode(node: ChronoNode): JourneySource {
  return {
    id: node.id,
    title: node.title,
    author: node.author,
    authorRole: node.authorBadge ?? "公开身份未标注",
    dateLabel: node.dateLabel,
    contentType: node.contentType ?? "知乎公开内容",
    excerpt: node.excerpt,
    fullExcerpt: node.fullExcerpt,
    url: node.url,
  };
}

function evidenceSummary(sources: JourneySource[]) {
  return sources
    .slice(0, 3)
    .map(
      (source) =>
        `${source.author}《${clipText(source.title, 40)}》（${source.dateLabel}）`,
    )
    .join("；");
}

function viewpointStance() {
  return {
    stance: "uncertain" as const,
    label: "来源表达，系统未判定立场",
  };
}

function viewpointTags(text: string, domain: QuestionDomain) {
  const tags = viewpointTagRules
    .filter(
      (rule) =>
        (rule.domains as readonly QuestionDomain[]).includes(domain) &&
        rule.pattern.test(text),
    )
    .map((rule) => rule.label);
  return tags.length > 0 ? tags.slice(0, 4) : ["公开叙述"];
}

const explanationClausePattern =
  /(因为|由于|导致|造成|使得|从而|通过|依靠|用于|为了|维持|调节|控制|触发|引起|促进|抑制|增加|减少|升高|降低|扩张|收缩|产生|消耗|转化|带走|防止|避免)/;
const explanationLeadPattern =
  /^(?:首先|其次|再次|同时|此时|这时|于是|因此|所以|但是|不过|而且|另外|事实上|也就是说|简单说|例如|比如|天热时|天冷时|遇冷|受热)/;

function semanticFingerprint(value: string) {
  const normalized = value
    .normalize("NFKC")
    .toLocaleLowerCase("zh-CN")
    .replace(/[^\p{Script=Han}\p{L}\p{N}]+/gu, "");
  const grams = new Set<string>();
  for (let index = 0; index < normalized.length - 1; index += 1) {
    grams.add(normalized.slice(index, index + 2));
  }
  return grams;
}

function fingerprintsAreClose(left: Set<string>, right: Set<string>) {
  if (left.size === 0 || right.size === 0) return false;
  let intersection = 0;
  left.forEach((gram) => {
    if (right.has(gram)) intersection += 1;
  });
  const union = left.size + right.size - intersection;
  return (
    intersection / union >= 0.38 ||
    (intersection >= 3 &&
      intersection / Math.min(left.size, right.size) >= 0.46)
  );
}

function mechanismTitle(sentence: string) {
  const afterLabel = sentence.includes("：")
    ? sentence.slice(sentence.lastIndexOf("：") + 1)
    : sentence.includes(":")
      ? sentence.slice(sentence.lastIndexOf(":") + 1)
      : sentence;
  const clauses = afterLabel
    .split(/[，,、；;]/u)
    .map((clause) =>
      clause
        .trim()
        .replace(/^(因为|由于)/, "")
        .replace(explanationLeadPattern, "")
        .trim(),
    )
    .filter((clause) => clause.length >= 4);
  const actionClauses = clauses.filter(
    (clause) =>
      explanationClausePattern.test(clause) &&
      clause.length <= 28 &&
      !/^(这些|这个|这种|它|其|其中)/.test(clause),
  );
  const selected =
    actionClauses.at(-1) ??
    actionClauses[0] ??
    clauses.find((clause) => clause.length <= 22) ??
    clauses[0] ??
    sentence;
  return clipText(
    selected
      .replace(/^(可以|能够|会让|让|使|从而)/, "")
      .replace(/[。！？!?]+$/u, "")
      .trim(),
    20,
  );
}

function buildMechanismFactors(
  question: string,
  sources: JourneySource[],
  sourceRelevance: Map<string, number>,
  existingCount: number,
): JourneyFactor[] {
  const targetCount =
    Math.min(5, Math.max(3, existingCount + 4)) - existingCount;
  if (targetCount <= 0) return [];

  const candidates = sources.flatMap((source) => {
    const text = `${source.fullExcerpt || source.excerpt}`.replace(/\s+/g, " ");
    return text
      .split(/[。！？!?；;\n]+/u)
      .map((sentence) => sentence.trim())
      .filter(
        (sentence) =>
          sentence.length >= 12 &&
          sentence.length <= 180 &&
          explanationClausePattern.test(sentence),
      )
      .map((sentence) => {
        const title = mechanismTitle(sentence);
        return {
          source,
          sentence,
          title,
          fingerprint: semanticFingerprint(`${title} ${sentence}`),
          score:
            (explanationClausePattern.test(sentence) ? 3 : 0) +
            (causalLanguage.test(sentence) ? 2 : 0) +
            Math.min(4, (sourceRelevance.get(source.id) ?? 0) * 1.1) +
            Math.min(1, sentence.length / 120),
        };
      });
  });

  const groups: Array<{
    representative: (typeof candidates)[number];
    sourceIds: Set<string>;
  }> = [];

  candidates
    .sort((left, right) => right.score - left.score)
    .forEach((candidate) => {
      const similar = groups.find(
        (group) =>
          fingerprintsAreClose(
            group.representative.fingerprint,
            candidate.fingerprint,
          ),
      );
      if (similar) {
        similar.sourceIds.add(candidate.source.id);
        return;
      }
      groups.push({
        representative: candidate,
        sourceIds: new Set([candidate.source.id]),
      });
    });

  const selected: typeof groups = [];
  const prioritized = groups.sort(
    (left, right) =>
      right.representative.score +
      (right.sourceIds.size - 1) * 1.4 -
      (left.representative.score + (left.sourceIds.size - 1) * 1.4),
  );
  const prioritizedSources = [...sources].sort(
    (left, right) =>
      (sourceRelevance.get(right.id) ?? 0) -
      (sourceRelevance.get(left.id) ?? 0),
  );

  for (let pass = 0; pass < 2 && selected.length < targetCount; pass += 1) {
    prioritizedSources.forEach((source) => {
      if (selected.length >= targetCount) return;
      const group = prioritized.find(
        (candidate) =>
          candidate.representative.source.id === source.id &&
          !selected.includes(candidate) &&
          !selected.some(
            (item) =>
              fingerprintsAreClose(
                item.representative.fingerprint,
                candidate.representative.fingerprint,
              ),
          ),
      );
      if (group) selected.push(group);
    });
  }

  return selected.map(({ representative, sourceIds }, index) => {
    const matched = sources.filter((source) => sourceIds.has(source.id));
    const causal = causalLanguage.test(representative.sentence);
    const evidenceStatus = causal
      ? ("source-explanation" as const)
      : matched.length >= 2
        ? ("multi-source-mention" as const)
        : ("pending" as const);
    const statusLabel = causal
      ? "来源提出解释 · 待独立核验"
      : matched.length >= 2
        ? "多来源提及 · 不等于已核实"
        : "待核验";
    const position = factorPositions[(existingCount + index) % factorPositions.length];

    return {
      id: `mechanism-${existingCount + index + 1}`,
      title: representative.title,
      eyebrow: "来源机制",
      category: "mechanism",
      categoryLabel: categoryLabels.mechanism,
      tone: factorTones[(existingCount + index) % factorTones.length],
      shape: factorShapes[(existingCount + index) % factorShapes.length],
      x: position.x,
      y: position.y,
      summary:
        `当前有 ${matched.length} 条来源提出“${representative.title}”这一解释环节。` +
        `例如 ${representative.source.author} 在 ${representative.source.dateLabel} 的` +
        `${representative.source.contentType}中写道：“${clipText(representative.sentence, 110)}”`,
      definition:
        `“${representative.title}”是当前来源直接提出的一个作用环节，` +
        "它说明哪些条件、机制或行动参与了当前问题的发生。",
      mechanism:
        `来源把“${representative.sentence}”放在解释链条中；` +
        "这一环节可能通过改变条件、调整资源或触发后续反应来影响结果。",
      consequence:
        `它可能改变“${clipText(question, 38)}”中的判断条件，但当前只能确认来源提出过这一解释。`,
      evidence: evidenceSummary(matched),
      evidenceIds: matched.map((source) => source.id),
      evidenceStatus,
      statusLabel,
      related: [],
      question:
        `在“${clipText(question, 34)}”中，“${representative.title}”通过什么机制产生作用？`,
      caution:
        "这里展示的是来源明确提出的解释环节，不等于已经通过独立实验或调查完成因果核验。",
    };
  });
}

function buildFactors(
  question: string,
  sources: JourneySource[],
): JourneyFactor[] {
  const factors: JourneyFactor[] = [];
  const domain = classifyQuestionDomain(question);
  const anchors = extractQuestionAnchors(question);
  const sourceRelevance = new Map(
    sources.map((source) => {
      const text = `${source.title} ${source.excerpt} ${source.contentType}`
        .normalize("NFKC")
        .toLocaleLowerCase("zh-CN");
      return [
        source.id,
        anchors.filter((anchor) => text.includes(anchor)).length,
      ] as const;
    }),
  );
  const topicalSources = sources
    .filter((source) =>
      sourceMatchesQuestion(
        question,
        `${source.title} ${source.excerpt} ${source.contentType}`,
      ),
    )
    .sort(
      (left, right) =>
        (sourceRelevance.get(right.id) ?? 0) -
        (sourceRelevance.get(left.id) ?? 0),
    );
  if (topicalSources.length === 0) return [];
  const directSources = topicalSources.slice(0, 3);

  factorRules.forEach((rule, index) => {
    if (rule.domains && !rule.domains.includes(domain)) {
      return;
    }
    if (
      rule.category !== "direct" &&
      !categoryIsRelevantToQuestion(domain, rule.category, question)
    ) {
      return;
    }
    const matched =
      rule.category === "direct"
        ? directSources
        : topicalSources
            .filter((source) => {
              const text =
                `${source.title} ${source.excerpt} ${source.contentType}`;
              return (
                rule.pattern?.test(text) &&
                (rule.evidencePattern
                  ? rule.evidencePattern.test(text)
                  : sourceHasCategoryExpression(
                      text,
                      rule.category as FactorSemanticCategory,
                    ))
              );
            })
            .sort(
              (left, right) =>
                (sourceRelevance.get(right.id) ?? 0) -
                (sourceRelevance.get(left.id) ?? 0),
            );

    if (matched.length === 0) return;
    const representative = matched[0];
    const representativeExcerpt = representative.excerpt
      .replace(/\s+/g, " ")
      .trim();
    const hasCausalExplanation = matched.some((source) =>
      causalLanguage.test(`${source.title} ${source.excerpt}`),
    );
    const evidenceStatus = hasCausalExplanation
      ? ("source-explanation" as const)
      : matched.length >= 2
        ? ("multi-source-mention" as const)
        : ("pending" as const);
    const statusLabel = hasCausalExplanation
      ? "来源提出解释 · 待独立核验"
      : matched.length >= 2
        ? "多来源提及 · 不等于已核实"
        : "待核验";
    const position = factorPositions[index] ?? {
      x: 50,
      y: 50,
    };

    factors.push({
        id: `${rule.category}-${index + 1}`,
        title: rule.label,
        eyebrow: rule.eyebrow,
        category: rule.category,
        categoryLabel: categoryLabels[rule.category],
        tone: factorTones[index % factorTones.length],
        shape: factorShapes[index % factorShapes.length],
        x: position.x,
        y: position.y,
        summary:
          `当前有 ${matched.length} 条来源与这一因素直接相关。` +
          `例如 ${representative.author} 在 ${representative.dateLabel} 的${representative.contentType}中提出：` +
          `“${representativeExcerpt}”`,
        definition: rule.definition,
        mechanism: rule.mechanism,
        consequence:
          `它可能改变“${clipText(question, 38)}”中的判断条件，但本次材料只显示公开解释或共同出现，不能单凭这一点确认因果关系。`,
        evidence: evidenceSummary(matched),
        evidenceIds: matched.map((source) => source.id),
        evidenceStatus,
        statusLabel,
        related: [],
        question: `在“${clipText(question, 34)}”中，${rule.label}具体通过什么机制产生影响？`,
        caution:
          "这里只记录来源提及、来源自己的解释或多条来源的共同指向。除非出现独立核验记录，页面不会把任一等级写成“已核实”。",
      });
  });

  const uniqueFactors = factors.filter((factor, index) => {
    const titleKey = factor.title.replace(/[\s·、，,。；;：:（）()]/g, "");
    return (
      factors.findIndex(
        (candidate) =>
          candidate.title.replace(/[\s·、，,。；;：:（）()]/g, "") ===
          titleKey,
      ) === index
    );
  });
  const completeFactors =
    uniqueFactors.length < 3
      ? [
          ...uniqueFactors,
          ...buildMechanismFactors(
            question,
            topicalSources,
            sourceRelevance,
            uniqueFactors.length,
          ),
        ]
      : uniqueFactors;

  return completeFactors.map((factor) => ({
      ...factor,
      related: completeFactors
        .filter(
          (candidate) =>
            candidate.id !== factor.id &&
            candidate.evidenceIds.some((id) =>
              factor.evidenceIds.includes(id),
            ),
        )
        .map((candidate) => candidate.id),
    }));
}

function factorRelationType(
  left: JourneyFactor,
  right: JourneyFactor,
) {
  const categories = new Set([left.category, right.category]);
  if (categories.has("direct")) return "背景条件与影响因素";
  if (categories.has("evidence")) return "影响判断与核验条件";
  if (
    categories.has("institution") ||
    categories.has("environment")
  ) {
    return "共同影响";
  }
  if (left.category === right.category) return "相互作用";
  return "共同影响";
}

function buildFactorRelations(
  factors: JourneyFactor[],
  sources: JourneySource[],
) {
  const relations: JourneyFactorRelation[] = [];

  for (let leftIndex = 0; leftIndex < factors.length; leftIndex += 1) {
    for (
      let rightIndex = leftIndex + 1;
      rightIndex < factors.length;
      rightIndex += 1
    ) {
      const left = factors[leftIndex];
      const right = factors[rightIndex];
      const sharedIds = left.evidenceIds.filter((id) =>
        right.evidenceIds.includes(id),
      );
      if (sharedIds.length === 0) continue;
      const sharedSources = sources.filter((source) =>
        sharedIds.includes(source.id),
      );
      const relationType = factorRelationType(left, right);

      relations.push({
        id: `${left.id}--${right.id}`,
        from: left.id,
        to: right.id,
        title: `${left.title} ↔ ${right.title}`,
        kind: "shared-evidence",
        relationType,
        explanation:
          `本次有 ${sharedIds.length} 条来源同时提及“${left.title}”和“${right.title}”。` +
          `因此两者可以作为同一解释链条中的${relationType}来理解，` +
          "但共同出现本身不自动证明谁导致谁。",
        mechanism:
          `${left.title}：${left.mechanism} ` +
          `${right.title}：${right.mechanism} ` +
          "来源把它们放在同一组材料中出现，提示二者可能在相近条件下联动。",
        evidence: evidenceSummary(sharedSources),
        evidenceIds: sharedIds,
        limitations:
          sharedIds.length === 1
            ? "目前只有一条来源同时提到两者，关系方向和强度仍需更多材料核对。"
            : "多条来源共同提及只能加强关联线索，仍不能替代独立调查或因果识别。",
        caution: `两者共享 ${sharedIds.length} 条来源线索，只代表材料共同提及，不证明它们互为因果。`,
      });
    }
  }

  return relations.slice(0, 8);
}

function viewpointFromVoice(
  voice: TimeNodeVoice,
  sourceMap: Map<string, JourneySource>,
  domain: QuestionDomain,
): JourneyViewpoint {
  const text = `${voice.title} ${voice.excerpt}`;
  const stance = viewpointStance();
  const source = sourceMap.get(voice.sourceId);

  return {
    id: voice.sourceId,
    sourceId: voice.sourceId,
    title: voice.title,
    lens: voice.lens,
    excerpt: voice.excerpt,
    fullExcerpt: source?.fullExcerpt ?? voice.excerpt,
    author: voice.author,
    authorRole: voice.authorRole,
    dateLabel: voice.dateLabel,
    contentType: voice.contentType,
    sourceTitle: source?.title ?? voice.title,
    sourceUrl: voice.url,
    stance: stance.stance,
    stanceLabel: `${stance.label}（AI整理）`,
    expressionBasis: "来源公开内容摘要",
    analysisBasis: "系统主题归纳（未判定立场）",
    tags: viewpointTags(text, domain),
    distanceLabel: voice.distanceLabel,
  };
}

export function compareJourneyViewpoints(
  left: JourneyViewpoint,
  right: JourneyViewpoint,
): JourneyCollisionAnalysis {
  const sharedTags = left.tags.filter((tag) => right.tags.includes(tag));
  const type =
    sharedTags.length > 0 ? "shared-focus" : "different-focus";
  const typeLabel =
    type === "shared-focus"
      ? "共同关注，侧重点不同"
      : "材料关注点不同";

  return {
    type,
    typeLabel,
    sharedTags,
    sharedBasis:
      sharedTags.length > 0
        ? `两条来源都涉及${sharedTags.join("、")}，说明它们在同一组问题上提供了可对照材料。`
        : "当前摘要没有识别出稳定的共同主题词；只能说明两条公开表达的关注点不同。",
    coreDivergence:
      sharedTags.length > 0
          ? `两条来源都涉及${sharedTags.join("、")}，但摘要分别把重点放在不同证据与条件上。`
          : "两条来源没有共享清楚的分析标签，因此不能仅凭当前摘要声称它们互相反驳。",
    evidenceComparison:
      `${left.author}：${left.sourceTitle}（${left.dateLabel}，${left.contentType}）；` +
      `${right.author}：${right.sourceTitle}（${right.dateLabel}，${right.contentType}）。`,
    stanceDifference:
      `左侧为“${left.stanceLabel}”，右侧为“${right.stanceLabel}”。系统没有仅凭关键词替两条来源判定肯定或反对立场。`,
    limitations:
      "两条材料都只是单条公开内容，摘要可能省略上下文，也不能代表作者完整立场或群体意见。",
    caution:
      "关系分析用于组织阅读，不是事实裁决；是否真正冲突仍需回到两条原文核对。",
  };
}

export function buildLiveJourneyModel({
  timeline,
  question,
  sourceLabel,
}: {
  timeline: ChronoTimeline;
  question: string;
  sourceLabel?: string;
}): LiveJourneyModel {
  const referenceNodes = timeline.archiveNodes ?? timeline.nodes;
  const currentNode =
    timeline.nodes[timeline.nodes.length - 1] ?? referenceNodes[0];
  if (!currentNode) {
    throw new Error("当前话题没有可用于探索的来源节点。");
  }

  const history = buildTimeNodeHistory({
    node: currentNode,
    nodes: timeline.nodes,
    referenceNodes,
    question,
    timelineSource: timeline.source,
  });
  const sources = referenceNodes.map(sourceFromNode);
  const sourceMap = new Map(sources.map((source) => [source.id, source]));
  const domain = classifyQuestionDomain(question);
  const factors = buildFactors(question, sources);
  const factorRelations = buildFactorRelations(factors, sources);
  const viewpoints = history.voices.map((voice) =>
    viewpointFromVoice(voice, sourceMap, domain),
  );
  const tagCounts = new Map<string, number>();
  viewpoints.forEach((viewpoint) => {
    viewpoint.tags.forEach((tag) => {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    });
  });
  const keyTags = [...tagCounts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 2);
  const sourceKinds = new Map<string, number>();
  sources.forEach((source) => {
    sourceKinds.set(
      source.contentType,
      (sourceKinds.get(source.contentType) ?? 0) + 1,
    );
  });
  const sourceKindSummary = [...sourceKinds.entries()]
    .map(([kind, count]) => `${kind} ${count} 条`)
    .join("、");
  const representativeVoices = viewpoints.slice(0, 3);

  return {
    question,
    sourceLabel:
      sourceLabel ??
      (timeline.source === "live"
        ? "实时检索来源"
        : timeline.source === "curated"
          ? "策展来源"
          : "示例来源"),
    source: timeline.source,
    retrievedAt: timeline.retrievedAt,
    sources,
    timeline,
    history,
    factors,
    factorRelations,
    viewpoints,
    gaps: history.gaps,
    keyFindings: [
      `本次整理了 ${sources.length} 条可回查来源，发布时间从 ${timeline.rangeStart} 到 ${timeline.rangeEnd}；来源形态为${sourceKindSummary || "公开内容"}。`,
      ...factors.slice(0, 3).map(
        (factor) =>
          `“${factor.title}”涉及 ${factor.evidenceIds.length} 条本次来源；证据状态为${factor.statusLabel}。`,
      ),
      ...keyTags.map(
        ([tag, count]) =>
          `有 ${count} 条来源摘要出现“${tag}”线索，可作为后续核对与比较的入口，不代表已经形成共识。`,
      ),
    ].slice(0, 6),
    newUnderstandings: [
      `当前检索中的来源发布时间集中在 ${timeline.rangeStart}—${timeline.rangeEnd}。这只能说明本次来源的发布时间分布，不能替代事件发生时间。`,
      representativeVoices.length > 0
        ? `可从原文摘要直接核对的三条公开表达包括：${representativeVoices
            .map((voice) => `${voice.author}（${voice.dateLabel}）`)
            .join("、")}。`
        : "本次来源不足以提炼可回查的代表性公开表达。",
      keyTags.length > 0
        ? `系统在来源文字中识别到的高频讨论焦点是${keyTags
            .map(([tag]) => `“${tag}”`)
            .join("、")}；它们用于组织阅读，不代表作者已被判定为某个阵营。`
        : "当前来源没有形成稳定的讨论焦点，页面不会补写作者立场。",
      ...history.gaps.slice(0, 2).map((gap) => `仍需核验：${gap.missingEvidence}`),
    ],
  };
}
