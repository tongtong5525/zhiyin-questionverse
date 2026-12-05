export type QuestionDomain =
  | "oncology"
  | "academic-ai"
  | "education-career"
  | "technology"
  | "relationships"
  | "consumption"
  | "general";

export type FactorSemanticCategory =
  | "technology"
  | "institution"
  | "environment"
  | "responsibility"
  | "evidence";

const technologyPattern =
  /(AI|人工智能|生成式|大模型|算法|软件|机器人|自动化|数字|互联网|技术|代码|编程|编译|Lean|形式化|算力|猜想证明|定理证明)/i;
const academicPattern = /(论文|期刊|学术|审稿|同行评审|撤稿|勘误|SCI)/i;
const learningOutcomePattern =
  /(学生|学习者|成绩|考试|分数|课堂|作业|学习方法|学习效果|学习效率)/;
const educationRolePattern = /(教师|老师|家长)/;
const questionStopPhrases = [
  "为什么",
  "为何",
  "怎么样",
  "怎么",
  "如何",
  "是否",
  "会不会",
  "能不能",
  "可不可以",
  "应不应该",
  "是什么",
  "有什么",
  "有哪些",
  "请问",
  "应该",
  "可以",
  "可能",
  "需要",
  "愿意",
  "喜欢",
  "讨厌",
  "直接",
  "还是",
] as const;
const singleCharacterStopWords = new Set(
  "的了呢吗吧啊与和及或在对于把被让给从到中里上下是我你他她它们".split(
    "",
  ),
);
const categoryPatterns: Record<
  Exclude<FactorSemanticCategory, "technology">,
  RegExp
> = {
  institution:
    /(制度|政策|规定|规则|流程|监管|审查|评审|机构|学校|大学|医院|组织|管理|执行|落实|审批|补贴|财政|地方|基层|资金|配套)/,
  environment:
    /(行业|市场|竞争|社会|舆论|时代|趋势|环境|压力|需求|资源|生态|公众|传播|平台|媒介|城市|区域|人口|产业|就业|收入|生活成本|公共服务|公共资源|基本面)/,
  responsibility:
    /(责任|负责|参与者|平台|企业|机构|学校|医院|作者|编辑|家庭|父母|家长|政府|地方|基层|公司|银行|居民|购房者|借款人|教师|老师|学生|当事人)/,
  evidence:
    /(证据|数据|论文|研究|报告|图片|图像|检测|核验|证明|调查|实验|成绩|分数|考试|测验|测评|反馈|样本|案例|统计)/,
};
const categoryExpressionPatterns: Record<
  FactorSemanticCategory,
  RegExp
> = {
  technology:
    /(?:AI|人工智能|生成式|大模型|算法|模型|软件|机器人|自动化|技术|代码|编程|编译|Lean|形式化|算力)(?:技术|工具|系统|能力)?(?:正在|已经|会|可能|可以|能够|足以|用于|参与)?(?:改变|推动|替代|重塑|影响|降低|提高|提升|赋能|冲击|检测|生成|优化|压缩|构建|验证|复核|审阅)/i,
  institution:
    /(?:制度|政策|规定|规则|流程|监管|审查|评审|机构|学校|大学|医院|数学界|学术共同体)(?:正在|已经|会|可能|可以|需要|要求|限制|影响|改变|决定|导致|调整|约束|推动|制约|纳入|规定|管理|审查|审批|承担|审阅|复核)/,
  environment:
    /(?:行业|市场|竞争|社会|舆论|时代|趋势|环境|压力|需求|资源|平台|开源|协作|社区|全球|GitHub|研究社区|独立开发者)(?:正在|已经|会|可能|可以|加剧|改变|推动|塑造|影响|决定|制约|扩大|缩小|带来|形成|参与|接力|共同|构建)/i,
  responsibility:
    /(?:责任|负责|参与者|作者|编辑|审稿人|平台|企业|机构|学校|医院|家庭|父母|政府|公司|当事人|研究员|团队|开发者|贡献者|维护者|数学界)(?:需要|应当|承担|负责|回应|调查|审查|发布|决定|调整|转移|归属|介入|压缩|构建|验证|提交|维护|组织|审阅|复核)/,
  evidence:
    /(?:证据|数据|论文|研究|报告|图片|图像|检测|核验|调查|证明|定理|代码|仓库|验证结果)(?:显示|表明|支持|证明|来自|依赖|用于|不足|缺失|发现|记录|说明|压缩|通过|审阅|复核|构建)/,
};
const negationPattern =
  /(并非|并不是|并不|不是|没有|未能|不能|不会|不应|不需要|无关|不涉及|不等同|未必|难以证明|无法证明|不能说明|算不上|谈不上|而不是|而非)/;
const categoryRelationPattern =
  /(导致|造成|因为|由于|源于|原因|引发|使得|根源|决定|影响|取决于|产生|带来|改变|限制|制约|推动|降低|提高|提升|加剧|扩大|缩小|形成|反映|说明|表明|支持|依赖|用于|不足|缺失)/;
const domainCategoryAllowance: Record<
  QuestionDomain,
  ReadonlySet<FactorSemanticCategory>
> = {
  oncology: new Set([
    "technology",
    "institution",
    "responsibility",
    "evidence",
  ]),
  "academic-ai": new Set([
    "technology",
    "institution",
    "responsibility",
    "evidence",
  ]),
  "education-career": new Set([
    "technology",
    "institution",
    "environment",
    "responsibility",
    "evidence",
  ]),
  technology: new Set([
    "technology",
    "institution",
    "environment",
    "responsibility",
    "evidence",
  ]),
  relationships: new Set([
    "technology",
    "institution",
    "environment",
    "responsibility",
    "evidence",
  ]),
  consumption: new Set([
    "environment",
    "responsibility",
    "evidence",
  ]),
  general: new Set([
    "institution",
    "environment",
    "responsibility",
    "evidence",
  ]),
};

export function classifyQuestionDomain(question: string): QuestionDomain {
  const text = question.normalize("NFKC");

  if (/(癌症|癌细胞|肿瘤|抗癌)/.test(text)) {
    return "oncology";
  }
  if (technologyPattern.test(text) && academicPattern.test(text)) {
    return "academic-ai";
  }
  if (learningOutcomePattern.test(text)) {
    return "education-career";
  }
  if (educationRolePattern.test(text) && /(学校|课程|教育|课堂|作业)/.test(text)) {
    return "education-career";
  }
  if (
    /(考研|读研|研究生|硕士|博士|学历|就业|求职|找工作|校招|职业|工作)/.test(
      text,
    )
  ) {
    return "education-career";
  }
  if (technologyPattern.test(text)) {
    return "technology";
  }
  if (
    /(结婚|婚姻|恋爱|朋友|家庭|父母|亲密关系|社交|大城市|城市拥挤|拥挤|疏离|人情|孤独|邻里|社区|城市化)/.test(
      text,
    )
  ) {
    return "relationships";
  }
  if (/(消费|购买|买|价格|值得|品牌|手机|商品|钱)/.test(text)) {
    return "consumption";
  }

  return "general";
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function extractQuestionAnchors(question: string) {
  const normalized = question.normalize("NFKC").toLocaleLowerCase("zh-CN");
  const anchors = new Set<string>();

  for (const token of normalized.match(/[a-z][a-z0-9+#.-]{1,}/g) ?? []) {
    anchors.add(token);
  }

  const withoutStopPhrases = questionStopPhrases.reduce(
    (value, phrase) =>
      value.replace(new RegExp(escapeRegExp(phrase), "giu"), " "),
    normalized,
  );
  const chunks = withoutStopPhrases.split(
    /[^\p{Script=Han}\p{L}\p{N}]+/u,
  );

  for (const rawChunk of chunks) {
    const chunk = rawChunk.trim();
    if (!chunk) continue;
    if (chunk.length === 1) {
      if (!singleCharacterStopWords.has(chunk)) anchors.add(chunk);
      continue;
    }

    for (let index = 0; index < chunk.length - 1; index += 1) {
      const anchor = chunk.slice(index, index + 2);
      if (
        !singleCharacterStopWords.has(anchor[0]) &&
        !singleCharacterStopWords.has(anchor[1])
      ) {
        anchors.add(anchor);
      }
    }
    if (chunk.length <= 6) anchors.add(chunk);
  }

  return [...anchors].slice(0, 24);
}

export function sourceMatchesQuestion(
  question: string,
  sourceText: string,
) {
  const normalizedSource = sourceText
    .normalize("NFKC")
    .toLocaleLowerCase("zh-CN");
  const anchors = extractQuestionAnchors(question);
  return (
    anchors.length > 0 &&
    anchors.some((anchor) => normalizedSource.includes(anchor))
  );
}

export function categoryIsRelevantToQuestion(
  domain: QuestionDomain,
  category: FactorSemanticCategory,
  question: string,
) {
  if (domainCategoryAllowance[domain].has(category)) return true;
  if (category === "technology") {
    return technologyPattern.test(question);
  }
  return categoryPatterns[category].test(question);
}

export function sourceHasCategoryExpression(
  sourceText: string,
  category: FactorSemanticCategory,
) {
  const pattern = categoryExpressionPatterns[category];
  const signalPattern =
    category === "technology" ? technologyPattern : categoryPatterns[category];
  const clauses = sourceText
    .normalize("NFKC")
    .split(/[。！？!?；;，,]+/u)
    .map((clause) => clause.trim())
    .filter(Boolean);

  return clauses.some(
    (clause) =>
      !negationPattern.test(clause) &&
      (pattern.test(clause) ||
        (signalPattern.test(clause) &&
          categoryRelationPattern.test(clause))),
  );
}
