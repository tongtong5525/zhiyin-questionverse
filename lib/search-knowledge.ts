import type {
  KnowledgeCategoryAssignment,
  KnowledgeCategoryValue,
  KnowledgeRelationType,
  LiveSearchErrorCode,
  LiveSearchSuccess,
  LiveSourceItem,
  SearchIntentSignal,
  SearchIntentValue,
  SearchKnowledgeExpansion,
  SearchKnowledgeMeta,
  SearchKnowledgeRelatedConcept,
} from "./live-search-types";

const TRAILING_QUERY_PUNCTUATION = /[\s，,、；;：:.。!?！？…·]+$/u;

function normalizeQuestionText(value?: string | null) {
  return (value ?? "")
    .normalize("NFKC")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(TRAILING_QUERY_PUNCTUATION, "")
    .trim();
}

const RELATION_LABELS: Record<KnowledgeRelationType, string> = {
  alias: "同义表达",
  broader: "上位概念",
  narrower: "下位概念",
  component: "组成概念",
  principle: "原理机制",
  method: "方法算法",
  metric: "评价指标",
  application: "实际应用",
  case: "案例线索",
  comparison: "对比概念",
};

const INTENT_LABELS: Record<SearchIntentValue, string> = {
  concept: "概念理解",
  principle: "原理探索",
  method: "方法学习",
  application: "实际应用",
  comparison: "对比分析",
  case: "案例研究",
};

export const KNOWLEDGE_CATEGORY_META: readonly {
  value: KnowledgeCategoryValue;
  label: string;
  description: string;
}[] = [
  {
    value: "direct",
    label: "直接匹配",
    description: "保留原查询返回的第一批内容。",
  },
  {
    value: "extension",
    label: "知识延伸",
    description: "由专业词条中的明确知识关系扩展得到。",
  },
  {
    value: "application",
    label: "实际应用",
    description: "来自应用关系或应用/落地语境。",
  },
  {
    value: "case",
    label: "案例探索",
    description: "来自案例关系或明确的案例/实践语境。",
  },
] as const;

type AliasDefinition = {
  term: string;
  confidence: number;
  rationale: string;
};

type RelatedDefinition = {
  term: string;
  relation: KnowledgeRelationType;
  confidence: number;
  rationale: string;
};

type KnowledgeEntry = {
  id: string;
  canonical: string;
  aliases: readonly AliasDefinition[];
  related: readonly RelatedDefinition[];
};

const KNOWLEDGE_ENTRIES: readonly KnowledgeEntry[] = [
  {
    id: "artificial-intelligence",
    canonical: "人工智能",
    aliases: [
      {
        term: "人工智能",
        confidence: 1,
        rationale: "规范中文专业术语。",
      },
      {
        term: "artificial intelligence",
        confidence: 0.98,
        rationale: "人工智能的英文全称。",
      },
      {
        term: "AI",
        confidence: 0.76,
        rationale: "常见缩写，单独出现时也可能泛指生成式工具。",
      },
    ],
    related: [
      {
        term: "计算机科学",
        relation: "broader",
        confidence: 0.94,
        rationale: "人工智能是计算机科学中研究智能行为的分支。",
      },
      {
        term: "机器学习",
        relation: "narrower",
        confidence: 0.99,
        rationale: "机器学习是人工智能的重要子领域。",
      },
      {
        term: "自然语言处理",
        relation: "narrower",
        confidence: 0.97,
        rationale: "自然语言处理是人工智能处理语言任务的分支。",
      },
      {
        term: "计算机视觉",
        relation: "narrower",
        confidence: 0.97,
        rationale: "计算机视觉是人工智能处理图像与视觉任务的分支。",
      },
      {
        term: "知识表示",
        relation: "component",
        confidence: 0.91,
        rationale: "知识表示研究如何让机器存储和使用知识。",
      },
      {
        term: "推荐系统",
        relation: "application",
        confidence: 0.94,
        rationale: "推荐系统是以机器学习等人工智能方法解决信息匹配问题的应用。",
      },
      {
        term: "智能问答",
        relation: "application",
        confidence: 0.94,
        rationale: "智能问答是自然语言处理与知识组织的典型应用。",
      },
      {
        term: "人工智能系统部署",
        relation: "case",
        confidence: 0.9,
        rationale: "部署语境可用于寻找人工智能落地的真实项目讨论。",
      },
      {
        term: "深度学习",
        relation: "comparison",
        confidence: 0.96,
        rationale: "深度学习常与更广义的人工智能概念进行范围对比。",
      },
    ],
  },
  {
    id: "machine-learning",
    canonical: "机器学习",
    aliases: [
      {
        term: "机器学习",
        confidence: 1,
        rationale: "规范中文专业术语。",
      },
      {
        term: "machine learning",
        confidence: 0.98,
        rationale: "机器学习的英文全称。",
      },
      {
        term: "ML",
        confidence: 0.74,
        rationale: "常见缩写，短文本中可能存在歧义。",
      },
    ],
    related: [
      {
        term: "人工智能",
        relation: "broader",
        confidence: 0.99,
        rationale: "机器学习是人工智能的重要子领域。",
      },
      {
        term: "监督学习",
        relation: "narrower",
        confidence: 0.98,
        rationale: "监督学习是利用带标签样本训练的机器学习范式。",
      },
      {
        term: "无监督学习",
        relation: "narrower",
        confidence: 0.97,
        rationale: "无监督学习是不依赖人工标签发现结构的机器学习范式。",
      },
      {
        term: "强化学习",
        relation: "narrower",
        confidence: 0.97,
        rationale: "强化学习通过环境反馈学习策略，是机器学习范式之一。",
      },
      {
        term: "特征工程",
        relation: "component",
        confidence: 0.96,
        rationale: "特征工程构造模型可使用的数据表示。",
      },
      {
        term: "梯度下降",
        relation: "principle",
        confidence: 0.97,
        rationale: "梯度下降是许多机器学习模型优化参数的训练机制。",
      },
      {
        term: "决策树",
        relation: "method",
        confidence: 0.96,
        rationale: "决策树是经典监督学习算法。",
      },
      {
        term: "模型评估",
        relation: "metric",
        confidence: 0.96,
        rationale: "模型评估用于衡量泛化性能，不等于训练集拟合程度。",
      },
      {
        term: "推荐系统",
        relation: "application",
        confidence: 0.96,
        rationale: "推荐系统广泛使用机器学习进行偏好建模和排序。",
      },
      {
        term: "学习分析",
        relation: "application",
        confidence: 0.9,
        rationale: "学习分析可以使用机器学习识别学习行为与风险。",
      },
      {
        term: "机器学习项目实践",
        relation: "case",
        confidence: 0.92,
        rationale: "项目实践语境用于寻找包含数据、训练与评估过程的案例。",
      },
      {
        term: "深度学习",
        relation: "comparison",
        confidence: 0.99,
        rationale: "深度学习是机器学习中以多层神经网络为主的方法分支。",
      },
    ],
  },
  {
    id: "association-rules",
    canonical: "关联规则",
    aliases: [
      {
        term: "关联规则",
        confidence: 1,
        rationale: "规范中文专业术语。",
      },
      {
        term: "association rule",
        confidence: 0.98,
        rationale: "关联规则的英文术语。",
      },
      {
        term: "association rules",
        confidence: 0.98,
        rationale: "关联规则的英文复数形式。",
      },
      {
        term: "关联规则分析",
        confidence: 0.96,
        rationale: "指使用关联规则发现变量共现模式的分析任务。",
      },
      {
        term: "关联规则挖掘",
        confidence: 0.99,
        rationale: "关联规则挖掘是从事务数据中发现频繁共现规则的子领域。",
      },
    ],
    related: [
      {
        term: "数据挖掘",
        relation: "broader",
        confidence: 0.99,
        rationale: "关联规则挖掘是数据挖掘中的模式发现问题。",
      },
      {
        term: "频繁项集",
        relation: "component",
        confidence: 0.99,
        rationale: "频繁项集是生成关联规则的基础中间结果。",
      },
      {
        term: "Apriori",
        relation: "method",
        confidence: 0.99,
        rationale: "Apriori 是生成频繁项集并提取关联规则的经典算法。",
      },
      {
        term: "FP-Growth",
        relation: "method",
        confidence: 0.99,
        rationale: "FP-Growth 是使用频繁模式树挖掘频繁项集的经典算法。",
      },
      {
        term: "支持度",
        relation: "metric",
        confidence: 0.99,
        rationale: "支持度衡量项集或规则在事务集合中的出现比例。",
      },
      {
        term: "置信度",
        relation: "metric",
        confidence: 0.99,
        rationale: "置信度衡量规则前件出现时后件同时出现的条件比例。",
      },
      {
        term: "提升度",
        relation: "metric",
        confidence: 0.98,
        rationale: "提升度比较规则联合出现概率与独立假设下的期望概率。",
      },
      {
        term: "购物篮分析",
        relation: "application",
        confidence: 0.98,
        rationale: "购物篮分析使用关联规则发现商品共同购买模式。",
      },
      {
        term: "教育数据挖掘",
        relation: "application",
        confidence: 0.96,
        rationale: "教育数据挖掘可使用关联规则分析学习行为或资源使用模式。",
      },
      {
        term: "关联规则应用案例",
        relation: "case",
        confidence: 0.93,
        rationale: "用于寻找包含数据准备、指标阈值与结果解释的应用案例。",
      },
      {
        term: "序列模式",
        relation: "comparison",
        confidence: 0.94,
        rationale: "序列模式关注带时间顺序的共现关系，可与无序关联规则对比。",
      },
    ],
  },
  {
    id: "neural-network",
    canonical: "神经网络",
    aliases: [
      {
        term: "神经网络",
        confidence: 1,
        rationale: "规范中文专业术语。",
      },
      {
        term: "neural network",
        confidence: 0.98,
        rationale: "神经网络的英文术语。",
      },
      {
        term: "neural networks",
        confidence: 0.98,
        rationale: "神经网络的英文复数形式。",
      },
      {
        term: "人工神经网络",
        confidence: 0.97,
        rationale: "用于区别于生物神经系统的人工计算模型。",
      },
    ],
    related: [
      {
        term: "机器学习",
        relation: "broader",
        confidence: 0.98,
        rationale: "神经网络是机器学习中的一大类参数化模型。",
      },
      {
        term: "神经元",
        relation: "component",
        confidence: 0.98,
        rationale: "人工神经元是神经网络执行加权求和与激活计算的基本单元。",
      },
      {
        term: "激活函数",
        relation: "component",
        confidence: 0.98,
        rationale: "激活函数为神经网络引入非线性表达能力。",
      },
      {
        term: "反向传播",
        relation: "principle",
        confidence: 0.99,
        rationale: "反向传播计算损失对各层参数的梯度，是神经网络训练核心机制。",
      },
      {
        term: "梯度下降",
        relation: "principle",
        confidence: 0.97,
        rationale: "梯度下降依据梯度更新神经网络参数。",
      },
      {
        term: "反向传播训练",
        relation: "method",
        confidence: 0.96,
        rationale: "反向传播训练包含前向计算、损失计算、梯度和参数更新。",
      },
      {
        term: "卷积神经网络",
        relation: "narrower",
        confidence: 0.98,
        rationale: "卷积神经网络是面向网格结构数据的重要网络类型。",
      },
      {
        term: "循环神经网络",
        relation: "narrower",
        confidence: 0.97,
        rationale: "循环神经网络是处理序列依赖的重要网络类型。",
      },
      {
        term: "图像识别",
        relation: "application",
        confidence: 0.98,
        rationale: "图像识别是神经网络，尤其卷积网络的典型应用。",
      },
      {
        term: "自然语言处理",
        relation: "application",
        confidence: 0.95,
        rationale: "神经网络广泛用于自然语言处理任务。",
      },
      {
        term: "神经网络训练案例",
        relation: "case",
        confidence: 0.92,
        rationale: "用于寻找包含数据、网络结构、训练与误差分析的案例。",
      },
      {
        term: "Transformer",
        relation: "comparison",
        confidence: 0.96,
        rationale: "Transformer 是基于注意力机制的神经网络架构，可与卷积、循环网络比较。",
      },
    ],
  },
  {
    id: "educational-technology",
    canonical: "教育技术",
    aliases: [
      {
        term: "教育技术",
        confidence: 1,
        rationale: "规范中文专业术语。",
      },
      {
        term: "educational technology",
        confidence: 0.97,
        rationale: "教育技术的英文术语。",
      },
      {
        term: "EdTech",
        confidence: 0.84,
        rationale: "教育科技的常见英文缩写，范围可能偏向产品与产业。",
      },
      {
        term: "教育科技",
        confidence: 0.82,
        rationale: "常见相邻表达，但可能更强调产业与技术产品。",
      },
    ],
    related: [
      {
        term: "教育科学",
        relation: "broader",
        confidence: 0.92,
        rationale: "教育技术以教育理论与学习研究为重要基础。",
      },
      {
        term: "教学设计",
        relation: "narrower",
        confidence: 0.98,
        rationale: "教学设计是教育技术中规划学习目标、活动与评价的核心领域。",
      },
      {
        term: "学习分析",
        relation: "narrower",
        confidence: 0.97,
        rationale: "学习分析使用学习过程数据分析并改进学习支持。",
      },
      {
        term: "在线学习",
        relation: "narrower",
        confidence: 0.97,
        rationale: "在线学习是教育技术支持的典型学习形态。",
      },
      {
        term: "学习管理系统",
        relation: "component",
        confidence: 0.95,
        rationale: "学习管理系统承载课程资源、学习活动与过程数据。",
      },
      {
        term: "ADDIE模型",
        relation: "method",
        confidence: 0.92,
        rationale: "ADDIE 是教学设计中常用的分析、设计、开发、实施与评价框架。",
      },
      {
        term: "学习成效评估",
        relation: "metric",
        confidence: 0.94,
        rationale: "学习成效评估用于判断教育技术干预是否支持目标达成。",
      },
      {
        term: "个性化学习",
        relation: "application",
        confidence: 0.97,
        rationale: "个性化学习根据学习者状态调整内容或支持策略。",
      },
      {
        term: "智能导学系统",
        relation: "application",
        confidence: 0.96,
        rationale: "智能导学系统是教育技术与人工智能结合的应用。",
      },
      {
        term: "课堂技术应用",
        relation: "application",
        confidence: 0.94,
        rationale: "课堂技术应用指将技术纳入具体教学活动与评价。",
      },
      {
        term: "教育技术应用案例",
        relation: "case",
        confidence: 0.94,
        rationale: "用于寻找包含教学问题、技术方案、实施过程与评价的案例。",
      },
      {
        term: "教育数据挖掘",
        relation: "comparison",
        confidence: 0.93,
        rationale: "教育数据挖掘聚焦教育数据分析，可与更广泛的教育技术比较。",
      },
    ],
  },
];

type IntentRule = {
  value: SearchIntentValue;
  cues: readonly { term: string; weight: number }[];
};

const INTENT_RULES: readonly IntentRule[] = [
  {
    value: "concept",
    cues: [
      { term: "是什么", weight: 1.5 },
      { term: "什么是", weight: 1.5 },
      { term: "定义", weight: 1.4 },
      { term: "概念", weight: 1.2 },
      { term: "含义", weight: 1.2 },
      { term: "怎么理解", weight: 1 },
    ],
  },
  {
    value: "principle",
    cues: [
      { term: "原理", weight: 1.6 },
      { term: "为什么", weight: 1.3 },
      { term: "如何工作", weight: 1.5 },
      { term: "怎么工作", weight: 1.5 },
      { term: "工作机制", weight: 1.6 },
      { term: "本质", weight: 1.3 },
      { term: "训练过程", weight: 1.2 },
      { term: "数学原理", weight: 1.5 },
    ],
  },
  {
    value: "method",
    cues: [
      { term: "怎么学", weight: 1.3 },
      { term: "如何学", weight: 1.3 },
      { term: "如何学习", weight: 1.5 },
      { term: "怎么学习", weight: 1.5 },
      { term: "怎样学习", weight: 1.5 },
      { term: "系统学习", weight: 1.7 },
      { term: "想要学习", weight: 1.3 },
      { term: "想学习", weight: 1.2 },
      { term: "学习路线", weight: 1.6 },
      { term: "方法", weight: 1.1 },
      { term: "算法", weight: 1.2 },
      { term: "教程", weight: 1.4 },
      { term: "如何训练", weight: 1.4 },
      { term: "怎么训练", weight: 1.4 },
      { term: "实现", weight: 1 },
      { term: "步骤", weight: 1.1 },
    ],
  },
  {
    value: "application",
    cues: [
      { term: "应用", weight: 1.6 },
      { term: "用于", weight: 1.4 },
      { term: "落地", weight: 1.4 },
      { term: "实践", weight: 1 },
      { term: "能做什么", weight: 1.2 },
      { term: "场景", weight: 1.1 },
      { term: "教育数据挖掘", weight: 1.4 },
    ],
  },
  {
    value: "comparison",
    cues: [
      { term: "区别", weight: 1.8 },
      { term: "对比", weight: 1.7 },
      { term: "比较", weight: 1.3 },
      { term: "差异", weight: 1.6 },
      { term: "优劣", weight: 1.4 },
      { term: "vs", weight: 1.8 },
    ],
  },
  {
    value: "case",
    cues: [
      { term: "案例", weight: 1.9 },
      { term: "实例", weight: 1.6 },
      { term: "实战", weight: 1.5 },
      { term: "项目", weight: 1 },
      { term: "调查", weight: 1.2 },
      { term: "复盘", weight: 1.4 },
      { term: "真实经历", weight: 1.2 },
      { term: "经验", weight: 1 },
    ],
  },
];

const INTENT_RELATION_BONUS: Record<
  SearchIntentValue,
  Partial<Record<KnowledgeRelationType, number>>
> = {
  concept: { narrower: 0.22, component: 0.18, principle: 0.12 },
  principle: { principle: 0.34, component: 0.18, method: 0.08 },
  method: { method: 0.34, narrower: 0.2, component: 0.08 },
  application: { application: 0.38, case: 0.12, method: 0.08 },
  comparison: { comparison: 0.4, narrower: 0.14, method: 0.06 },
  case: { case: 0.4, application: 0.18, method: 0.06 },
};

const INTENT_QUERY_MODIFIERS: Record<SearchIntentValue, string | null> = {
  concept: "基础概念",
  principle: "原理",
  method: "教程",
  application: "应用",
  comparison: "区别",
  case: "案例",
};

const CJK_CONTEXT_CUES = [
  "是什么",
  "什么是",
  "如何",
  "怎么",
  "怎样",
  "为什么",
  "有哪些",
  "包括",
  "原理",
  "机制",
  "本质",
  "应用",
  "用于",
  "落地",
  "方法",
  "算法",
  "学习",
  "训练",
  "类型",
  "区别",
  "对比",
  "案例",
  "真实案例",
  "实战案例",
  "应用案例",
  "实践",
  "评估",
  "技术",
  "模型",
  "教育",
  "数据",
  "系统",
  "理论",
  "基础",
  "挖掘",
  "分析",
  "研究",
  "课程",
  "教学",
  "评价",
  "场景",
  "实现",
  "工作",
  "解决",
  "推动",
  "在",
  "的",
  "与",
  "和",
  "及",
  "或",
] as const;

const NATURAL_QUERY_PREFIX_CUES = [
  "如何学习",
  "怎么学习",
  "怎样学习",
  "系统学习",
  "想要学习",
  "想学习",
  "想了解",
  "想理解",
  "了解",
  "请问",
  "请帮我",
  "帮我",
  "关于",
  "如何",
  "怎么",
  "怎样",
  "为什么",
  "什么是",
  "学习",
  "掌握",
  "理解",
  "讲解",
  "解释",
  "介绍",
  "分析",
  "研究",
  "和",
  "与",
  "及",
  "或",
  "在",
  "从",
  "对",
  "把",
  "将",
  "用",
  "通过",
] as const;

const CONCEPT_PREFIX_QUALIFIERS = [
  "人工",
  "传统",
  "深度",
  "卷积",
  "循环",
  "前馈",
  "多层",
  "脉冲",
] as const;

const REAL_WORLD_CONTEXT_CUES = [
  "银行",
  "信用卡",
  "欺诈识别",
  "信用评分",
  "金融机构",
  "保险公司",
  "医院",
  "医疗系统",
  "医疗影像",
  "疾病诊断",
  "学校",
  "教育机构",
  "课堂",
  "企业",
  "公司",
  "电商",
  "零售业",
  "零售场景",
  "零售企业",
  "零售商",
  "门店",
  "商品",
  "库存",
  "订单",
  "交易",
  "销售",
  "客户",
  "股票",
  "交易记录",
  "生产环境",
  "线上系统",
  "业务系统",
  "招聘",
  "营销",
  "风控",
  "故障诊断",
  "供应链",
  "制造企业",
  "运营商",
  "学习风险",
  "成绩预测",
] as const;

const GENERIC_ALGORITHM_TASKS = [
  "分类",
  "回归",
  "聚类",
  "矩阵运算",
  "数学推导",
  "代码实现",
] as const;

const APPLICATION_ACTION_CUES = [
  "使用",
  "采用",
  "应用于",
  "用于",
  "部署",
  "上线",
  "投入生产",
  "落地",
  "构建",
  "搭建",
  "识别",
  "预测",
  "推荐",
  "筛查",
  "诊断",
  "优化",
  "解决",
  "帮助",
  "支撑",
] as const;

const CASE_SIGNAL_CUES = [
  "案例",
  "实例",
  "实战",
  "项目复盘",
  "应用实例",
  "真实项目",
  "调查",
  "案例分析",
  "生产环境",
  "上线",
  "实验报告",
  "项目总结",
  "实际结果",
] as const;

const CASE_PROCESS_CUES = [
  "构建",
  "搭建",
  "训练",
  "部署",
  "实施",
  "上线",
  "清洗",
  "特征提取",
  "调参",
  "评估",
  "对比",
  "筛选",
  "量化",
  "预测",
  "识别",
] as const;

const CASE_RESULT_CUES = [
  "召回率",
  "准确率",
  "精确率",
  "F1",
  "AUC",
  "RMSE",
  "MAE",
  "误差下降",
  "效果提升",
  "性能提升",
  "实验结果",
  "评价结果",
  "测试结果",
] as const;

const TUTORIAL_CUES = [
  "学习笔记",
  "教程",
  "第一讲",
  "第六讲",
  "详解",
  "入门",
  "基础指南",
  "基本概念",
  "课程",
  "教材",
] as const;

const NEGATION_WINDOW =
  /(?:没有|没|并非|不是|未曾|未|不能|无法|不可|不再|并未|尚未|从未|不考虑|拒绝)[^，。！？；\n]{0,8}$/u;

function clamp(value: number, minimum = 0, maximum = 1) {
  return Math.min(maximum, Math.max(minimum, value));
}

function normalizedIncludes(value: string, term: string) {
  return value.includes(term.toLocaleLowerCase("zh-CN"));
}

function isAsciiTerm(term: string) {
  return /^[\x00-\x7F]+$/u.test(term);
}

function isCjkBoundaryAfter(query: string, end: number) {
  if (end >= query.length) return true;
  if (/[\s，,。；;：:、!?！？…·/+()[\]{}《》“”"'\-]/u.test(query[end])) {
    return true;
  }
  const rest = query.slice(end);
  return CJK_CONTEXT_CUES.some((cue) => rest.startsWith(cue));
}

function isCjkBoundaryBefore(query: string, start: number) {
  if (start <= 0) return true;
  if (/[\s，,。；;：:、!?！？…·/+()[\]{}《》“”"'\-]/u.test(query[start - 1])) {
    return true;
  }
  const prefix = query.slice(0, start).replace(/\s+/g, "");
  return (
    NATURAL_QUERY_PREFIX_CUES.some((cue) => prefix.endsWith(cue)) ||
    CONCEPT_PREFIX_QUALIFIERS.some((cue) => prefix.endsWith(cue))
  );
}

function findTermMatch(query: string, rawTerm: string) {
  const term = normalizeQuestionText(rawTerm).toLocaleLowerCase("zh-CN");
  if (!term) return null;
  const normalizedQuery = query.toLocaleLowerCase("zh-CN");

  if (isAsciiTerm(term)) {
    let start = normalizedQuery.indexOf(term);
    while (start >= 0) {
      const end = start + term.length;
      const before = normalizedQuery[start - 1] ?? "";
      const after = normalizedQuery[end] ?? "";
      if (
        (!before || !/[a-z0-9]/u.test(before)) &&
        (!after || !/[a-z0-9]/u.test(after))
      ) {
        return { start, end };
      }
      start = normalizedQuery.indexOf(term, start + 1);
    }
    return null;
  }

  let start = normalizedQuery.indexOf(term);
  while (start >= 0) {
    const end = start + term.length;
    if (
      isCjkBoundaryBefore(normalizedQuery, start) &&
      isCjkBoundaryAfter(normalizedQuery, end)
    ) {
      return { start, end };
    }
    start = normalizedQuery.indexOf(term, start + 1);
  }
  return null;
}

function findMatchedAlias(normalizedQuery: string) {
  const candidates = KNOWLEDGE_ENTRIES.flatMap((entry) =>
    entry.aliases.flatMap((alias) => {
      const match = findTermMatch(normalizedQuery, alias.term);
      return match
        ? [
            {
              entry,
              alias,
              match,
              score:
                alias.confidence * 10 +
                normalizeQuestionText(alias.term).length +
                (normalizeQuestionText(normalizedQuery) ===
                normalizeQuestionText(alias.term)
                  ? 20
                  : 0),
            },
          ]
        : [];
    }),
  );

  return candidates.sort(
    (left, right) =>
      right.score - left.score ||
      left.entry.id.localeCompare(right.entry.id) ||
      left.alias.term.localeCompare(right.alias.term, "zh-CN"),
  )[0];
}

function detectIntents(
  normalizedQuery: string,
  hasMatchedConcept: boolean,
): SearchIntentSignal[] {
  const normalized = normalizedQuery.toLocaleLowerCase("zh-CN");
  const signals = INTENT_RULES.flatMap((rule) => {
    const matched = rule.cues.filter((cue) =>
      normalizedIncludes(normalized, cue.term),
    );
    if (matched.length === 0) return [];
    const score = matched.reduce((total, cue) => total + cue.weight, 0);
    return [
      {
        value: rule.value,
        label: INTENT_LABELS[rule.value],
        confidence: Number(clamp(0.48 + score * 0.22, 0.45, 0.98).toFixed(3)),
        evidence: matched.map((cue) => cue.term),
      },
    ];
  });

  if (signals.length === 0 && hasMatchedConcept) {
    signals.push({
      value: "concept",
      label: INTENT_LABELS.concept,
      confidence: 0.72,
      evidence: ["查询主体是可识别的专业概念"],
    });
  }

  return signals.sort(
    (left, right) =>
      right.confidence - left.confidence ||
      left.value.localeCompare(right.value),
  );
}

function relatedConcept(
  definition: RelatedDefinition,
): SearchKnowledgeRelatedConcept {
  return {
    term: definition.term,
    relation: definition.relation,
    relationLabel: RELATION_LABELS[definition.relation],
    confidence: definition.confidence,
    rationale: definition.rationale,
  };
}

function selectExpansionDefinitions(
  entry: KnowledgeEntry,
  intents: SearchIntentSignal[],
) {
  const ranked = entry.related
    .filter((definition) => definition.confidence >= 0.84)
    .map((definition) => {
      const intentBonus = intents.reduce((total, signal) => {
        const bonus =
          INTENT_RELATION_BONUS[signal.value][definition.relation] ?? 0;
        return total + bonus * signal.confidence;
      }, 0);
      return {
        definition,
        score: definition.confidence + intentBonus,
      };
    })
    .sort(
      (left, right) =>
        right.score - left.score ||
        right.definition.confidence - left.definition.confidence ||
        left.definition.term.localeCompare(
          right.definition.term,
          "zh-CN",
        ),
    );

  if (ranked.length === 0) return [];

  const selected: RelatedDefinition[] = [];
  const add = (definition: RelatedDefinition) => {
    if (
      selected.length < 3 &&
      !selected.some((candidate) => candidate.term === definition.term)
    ) {
      selected.push(definition);
    }
  };

  add(ranked[0].definition);
  const primaryIntent = intents[0]?.value;
  const preferredRelations: KnowledgeRelationType[] =
    primaryIntent === "application"
      ? ["application", "case"]
      : primaryIntent === "case"
        ? ["case", "application"]
        : primaryIntent === "comparison"
          ? ["comparison"]
          : primaryIntent === "method"
            ? ["method", "narrower"]
            : primaryIntent === "principle"
              ? ["principle", "component"]
              : ["narrower", "component", "method"];

  for (const relation of preferredRelations) {
    const candidate = ranked.find(
      (item) => item.definition.relation === relation,
    );
    if (candidate) add(candidate.definition);
  }

  for (const item of ranked) {
    add(item.definition);
  }

  return selected;
}

function buildExpansionQuery(
  entry: KnowledgeEntry,
  selected: RelatedDefinition[],
  intents: SearchIntentSignal[],
) {
  if (selected.length === 0) return null;
  const modifier = intents[0]
    ? INTENT_QUERY_MODIFIERS[intents[0].value]
    : null;
  const terms = [
    ...new Set(
      selected
        .map((definition) => definition.term)
        .filter((term) => term !== entry.canonical),
    ),
  ];
  if (modifier) terms.push(modifier);

  let query = "";
  for (const term of terms) {
    const candidate = query ? `${query} ${term}` : term;
    if (candidate.length > 100) break;
    query = candidate;
  }
  return query || null;
}

export type KnowledgeUnderstanding = {
  normalizedQuery: string;
  matchedConcept: {
    id: string;
    canonical: string;
    matchedTerm: string;
    confidence: number;
  } | null;
  aliases: SearchKnowledgeMeta["aliases"];
  relatedConcepts: SearchKnowledgeRelatedConcept[];
  intents: SearchIntentSignal[];
  primaryIntent: SearchIntentValue | null;
  lowConfidence: boolean;
  expansionQuery: string | null;
  selectedExpansionTerms: string[];
};

export function understandSearchQuery(rawQuery: string): KnowledgeUnderstanding {
  const original = rawQuery.trim();
  const normalizedQuery = normalizeQuestionText(original);
  const matched = findMatchedAlias(normalizedQuery);
  const matchedConcept = matched
    ? {
        id: matched.entry.id,
        canonical: matched.entry.canonical,
        matchedTerm: matched.alias.term,
        confidence: matched.alias.confidence,
      }
    : null;
  const lowConfidence = !matchedConcept || matchedConcept.confidence < 0.85;
  const intents = detectIntents(
    normalizedQuery,
    Boolean(matchedConcept && !lowConfidence),
  );
  const selected = matched && !lowConfidence
    ? selectExpansionDefinitions(matched.entry, intents)
    : [];
  const expansionQuery =
    matched && !lowConfidence
      ? buildExpansionQuery(matched.entry, selected, intents)
      : null;
  const primaryIntent =
    intents[0] && intents[0].confidence >= 0.58
      ? intents[0].value
      : null;

  return {
    normalizedQuery,
    matchedConcept,
    aliases: matched
      ? matched.entry.aliases
          .filter((alias) => alias.term !== matched.alias.term)
          .map((alias) => ({
            term: alias.term,
            confidence: alias.confidence,
            rationale: alias.rationale,
          }))
      : [],
    relatedConcepts: matched
      ? matched.entry.related.map(relatedConcept)
      : [],
    intents,
    primaryIntent,
    lowConfidence,
    expansionQuery:
      expansionQuery && expansionQuery !== normalizedQuery
        ? expansionQuery
        : null,
    selectedExpansionTerms: selected.map((definition) => definition.term),
  };
}

function itemText(item: LiveSourceItem) {
  return `${item.title} ${item.excerpt}`.normalize("NFKC").toLocaleLowerCase(
    "zh-CN",
  );
}

function matchedRelationTerms(
  text: string,
  relation: KnowledgeRelationType,
  understanding: KnowledgeUnderstanding,
) {
  return understanding.relatedConcepts
    .filter(
      (concept) =>
        concept.relation === relation &&
        hasPositiveCue(text, concept.term),
    )
    .map((concept) => concept);
}

function matchedCues(text: string, cues: readonly string[]) {
  return cues.filter((cue) => normalizedIncludes(text, cue));
}

function isNegatedAt(text: string, index: number) {
  const prefix = text.slice(Math.max(0, index - 18), index);
  return NEGATION_WINDOW.test(prefix);
}

function hasPositiveCue(text: string, cue: string) {
  const normalizedCue = cue.toLocaleLowerCase("zh-CN");
  let index = text.indexOf(normalizedCue);
  while (index >= 0) {
    if (!isNegatedAt(text, index)) return true;
    index = text.indexOf(normalizedCue, index + normalizedCue.length);
  }
  return false;
}

function matchedPositiveCues(text: string, cues: readonly string[]) {
  return cues.filter((cue) => hasPositiveCue(text, cue));
}

function matchedKnowledgeTerms(
  text: string,
  understanding: KnowledgeUnderstanding,
) {
  if (!understanding.matchedConcept) return [];
  const concepts = [
    {
      term: understanding.matchedConcept.canonical,
      label: "规范概念",
      confidence: understanding.matchedConcept.confidence,
    },
    ...understanding.aliases.map((alias) => ({
      term: alias.term,
      label: "别名",
      confidence: alias.confidence,
    })),
    ...understanding.relatedConcepts.map((concept) => ({
      term: concept.term,
      label: concept.relationLabel,
      confidence: concept.confidence,
    })),
  ];
  return [
    ...new Map(
      concepts
        .filter((concept) => hasPositiveCue(text, concept.term))
        .sort(
          (left, right) =>
            right.term.length - left.term.length ||
            right.confidence - left.confidence,
        )
        .map((concept) => [concept.term, concept] as const),
    ).values(),
  ];
}

function matchedCaseResults(text: string) {
  const cues = matchedPositiveCues(text, CASE_RESULT_CUES);
  const pattern =
    /(?:召回率|准确率|精确率|f1|auc|rmse|mae)[^。；\n]{0,18}?\d+(?:\.\d+)?\s*%?/giu;
  const quantified = [...text.matchAll(pattern)]
    .filter((match) => !isNegatedAt(text, match.index ?? 0))
    .map((match) => match[0]);
  return [...new Set([...cues, ...quantified])];
}

function uniqueEvidence(values: string[]) {
  return [...new Set(values.filter(Boolean))];
}

function joinReasonParts(values: string[]) {
  return `${uniqueEvidence(
    values.map((value) => value.replace(/[。；]+$/u, "")),
  ).join("；")}。`;
}

function directCategory(
  understanding: KnowledgeUnderstanding,
): KnowledgeCategoryAssignment {
  return {
    value: "direct",
    label: "直接匹配",
    confidence: 1,
    evidence: [
      understanding.matchedConcept
        ? `原查询字面命中“${understanding.matchedConcept.matchedTerm}”`
        : `保留原查询“${understanding.normalizedQuery}”的结果`,
    ],
    reason: "该内容来自原查询的第一批结果，原查询始终优先。",
  };
}

function classifyExpansionItem(
  item: LiveSourceItem,
  understanding: KnowledgeUnderstanding,
): KnowledgeCategoryAssignment {
  const text = itemText(item);
  const knowledgeTerms = matchedKnowledgeTerms(text, understanding);
  const caseRelations = matchedRelationTerms(text, "case", understanding);
  const applicationRelations = matchedRelationTerms(
    text,
    "application",
    understanding,
  );
  const realWorldContexts = matchedPositiveCues(
    text,
    REAL_WORLD_CONTEXT_CUES,
  );
  const rawApplicationActions = matchedCues(
    text,
    APPLICATION_ACTION_CUES,
  );
  const applicationActions = matchedPositiveCues(
    text,
    APPLICATION_ACTION_CUES,
  );
  const negatedApplicationActions = rawApplicationActions.filter(
    (cue) => !applicationActions.includes(cue),
  );
  const caseSignals = matchedPositiveCues(text, CASE_SIGNAL_CUES);
  const caseProcesses = matchedPositiveCues(text, CASE_PROCESS_CUES);
  const caseResults = matchedCaseResults(text);
  const caseDatasets = matchedPositiveCues(text, [
    "真实数据集",
    "业务数据",
    "交易记录",
    "用户行为数据",
  ]);
  const tutorialCues = matchedCues(text, TUTORIAL_CUES);
  const genericTasks = matchedCues(text, GENERIC_ALGORITHM_TASKS);
  const knowledgeEvidence = knowledgeTerms
    .slice(0, 3)
    .map(
      (concept) =>
        `当前知识关系：${concept.term}（${concept.label}）`,
    );
  const hasKnowledgeRelation = knowledgeTerms.length > 0;
  const hasRealWorldContext = realWorldContexts.length > 0;
  const hasApplicationAction = applicationActions.length > 0;
  const hasApplicationRelation = applicationRelations.length > 0;
  const hasCaseObject =
    hasRealWorldContext || caseDatasets.length > 0;
  const hasCaseSignal =
    caseSignals.length > 0 ||
    caseRelations.length > 0 ||
    caseResults.length > 0;
  const hasCaseProcess = caseProcesses.length > 0;
  const hasCaseResult = caseResults.length > 0;
  const caseElementCount =
    Number(hasCaseObject) + Number(hasCaseProcess) + Number(hasCaseResult);

  if (
    hasKnowledgeRelation &&
    hasCaseSignal &&
    hasCaseObject &&
    caseElementCount >= 2
  ) {
    const caseActionEvidence = [
      hasCaseProcess
        ? `可核验过程：${caseProcesses.slice(0, 2).join("、")}`
        : "",
      hasCaseResult
        ? `可核验结果：${caseResults.slice(0, 2).join("、")}`
        : "",
    ]
      .filter(Boolean)
      .join("；");
    const evidence = uniqueEvidence([
      knowledgeEvidence[0] ?? "",
      caseRelations.length > 0
        ? `案例关系：${caseRelations[0].term}`
        : caseSignals.length > 0
          ? `案例信号：${caseSignals[0]}`
          : `可核验结果信号：${caseResults[0]}`,
      `可核验对象/场景：${[
        ...realWorldContexts,
        ...caseDatasets,
      ]
        .slice(0, 2)
        .join("、")}`,
      caseActionEvidence,
    ]);
    return {
      value: "case",
      label: "案例探索",
      confidence: Number(
        clamp(0.82 + evidence.length * 0.025, 0.84, 0.97).toFixed(3),
      ),
      evidence,
      reason:
        "双重门控通过：同时命中当前知识关系、案例信号、可核验对象，以及过程或结果要素；仅书名、教程或“实战”字样不算案例。",
    };
  }

  const applicationGatePassed =
    hasKnowledgeRelation &&
    hasApplicationAction &&
    hasRealWorldContext;

  if (applicationGatePassed) {
    const evidence = uniqueEvidence([
      knowledgeEvidence[0] ?? "",
      realWorldContexts.length > 0
        ? `现实对象/场景：${realWorldContexts.slice(0, 2).join("、")}`
        : "",
      `使用/采用语境：${applicationActions.slice(0, 2).join("、")}`,
      applicationRelations.length > 0
        ? `辅助应用关系：${applicationRelations[0].term}`
        : "",
    ]);
    return {
      value: "application",
      label: "实际应用",
      confidence: Number(
        clamp(0.8 + evidence.length * 0.025, 0.82, 0.96).toFixed(3),
      ),
      evidence: evidence.slice(0, 4),
      reason:
        "三重门控通过：同时命中当前知识关系、独立现实对象/场景，以及非否定的使用/采用语境；专业应用关系只作辅助，不替代现实场景。",
    };
  }

  const relationEvidence = knowledgeEvidence;
  const selectedEvidence = understanding.selectedExpansionTerms
    .filter((term) => normalizedIncludes(text, term))
    .map((term) => `受控扩展词：${term}`);
  const evidence = uniqueEvidence([
    ...relationEvidence,
    ...selectedEvidence,
  ]);
  const rejectedApplicationReason =
    !hasKnowledgeRelation
      ? "标题与摘要未命中当前专业概念关系，不能凭“应用/用于”泛词归类。"
      : !hasApplicationAction
        ? negatedApplicationActions.length > 0
          ? `应用动作处于否定语境（${negatedApplicationActions.join("、")}），不计为正向采用事实。`
          : "缺少真实的采用或使用语境。"
        : !hasRealWorldContext
          ? `缺少独立于知识关系、行业、组织、产品业务场景的现实对象${
              hasApplicationRelation
                ? "；专业应用关系不能单独替代现实场景"
                : ""
            }${
              genericTasks.length > 0
                ? `（${genericTasks.join("、")}）`
                : ""
            }。`
          : null;
  const rejectedCaseReason =
    !hasKnowledgeRelation
      ? "未命中当前专业概念关系。"
      : !hasCaseSignal
        ? "缺少案例、实例、实验或可核验结果信号。"
        : !hasCaseObject || caseElementCount < 2
          ? "只有案例/实战/教程措辞，缺少可核验对象以及过程或结果，不能列为案例。"
          : null;
  const gateReason = joinReasonParts([
    rejectedCaseReason ?? "",
    rejectedApplicationReason ?? "",
    tutorialCues.length > 0
      ? `内容包含教程语境（${tutorialCues.join("、")}），但未达到应用或案例双重门控。`
      : "",
    evidence.length > 0
      ? "扩展结果命中专业词条中的明确知识关系，但没有足够的现实应用或案例要素。"
      : "该内容由受控扩展查询返回，但没有足够的专业关系、现实应用或案例要素。",
  ]);

  return {
    value: "extension",
    label: "知识延伸",
    confidence: Number(
      clamp(0.72 + evidence.length * 0.04, 0.72, 0.94).toFixed(3),
    ),
    evidence:
      evidence.length > 0
        ? evidence.slice(0, 4)
        : ["来自本轮唯一的受控扩展查询"],
    reason: gateReason,
  };
}

function canonicalItemKey(item: LiveSourceItem) {
  const id = item.raw.ContentID?.trim();
  if (id) return `content:${id}`;
  try {
    const url = new URL(item.raw.Url ?? item.url);
    return `url:${url.hostname.toLocaleLowerCase("en-US")}${url.pathname}`.replace(
      /\/+$/,
      "",
    );
  } catch {
    return `url:${(item.raw.Url ?? item.url).trim()}`;
  }
}

export function mergeKnowledgeSearchItems(
  originalItems: LiveSourceItem[],
  expansionItems: LiveSourceItem[],
  understanding: KnowledgeUnderstanding,
) {
  const merged: LiveSourceItem[] = [];
  const seen = new Set<string>();
  let expansionAdded = 0;

  for (const item of originalItems) {
    const key = canonicalItemKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({
      ...item,
      retrievalOrigin: "original",
      knowledgeCategory: directCategory(understanding),
    });
  }

  for (const item of expansionItems) {
    const key = canonicalItemKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    expansionAdded += 1;
    merged.push({
      ...item,
      retrievalOrigin: "expansion",
      knowledgeCategory: classifyExpansionItem(item, understanding),
    });
  }

  const categories: Record<KnowledgeCategoryValue, number> = {
    direct: 0,
    extension: 0,
    application: 0,
    case: 0,
  };
  for (const item of merged) {
    const category = item.knowledgeCategory?.value ?? "direct";
    categories[category] += 1;
  }

  return {
    items: merged,
    categories,
    expansionAdded,
  };
}

function errorDetails(error: unknown): {
  code: LiveSearchErrorCode;
  message: string;
} {
  const candidate = error as {
    code?: LiveSearchErrorCode;
    message?: string;
  };
  return {
    code: candidate?.code ?? "UPSTREAM_ERROR",
    message:
      candidate?.message || "知识扩展检索失败，已保留原查询结果。",
  };
}

export interface KnowledgeRetrievalProvider {
  readonly kind: "keyword";
  search(
    query: string,
    options: {
      refresh?: boolean;
      purpose: "original" | "expansion";
    },
  ): Promise<LiveSearchSuccess>;
}

export async function searchKnowledgeWithProvider(
  rawQuery: string,
  provider: KnowledgeRetrievalProvider,
  options: { refresh?: boolean } = {},
): Promise<LiveSearchSuccess> {
  const understanding = understandSearchQuery(rawQuery);
  const original = await provider.search(rawQuery.trim(), {
    refresh: options.refresh,
    purpose: "original",
  });
  let expansionResult: LiveSearchSuccess | null = null;
  let expansionError: { code: LiveSearchErrorCode; message: string } | null =
    null;
  let expansionStatus: SearchKnowledgeExpansion["status"] = "not_available";
  let attemptedCalls = 1;

  if (understanding.expansionQuery) {
    attemptedCalls = 2;
    try {
      expansionResult = await provider.search(
        understanding.expansionQuery,
        {
          refresh: options.refresh,
          purpose: "expansion",
        },
      );
      expansionStatus = "completed";
    } catch (error) {
      expansionError = errorDetails(error);
      expansionStatus =
        expansionError.code === "EMPTY_RESULTS"
          ? "empty_results"
          : "failed";
    }
  }

  const expansionItems = expansionResult?.items ?? [];
  const merged = mergeKnowledgeSearchItems(
    original.items,
    expansionItems,
    understanding,
  );
  const expansionMessage =
    expansionStatus === "completed"
      ? `已执行 1 次受控扩展查询，返回 ${expansionItems.length} 条；合并时新增 ${merged.expansionAdded} 条。`
      : expansionStatus === "empty_results"
        ? "扩展查询没有返回可展示内容，原查询结果已完整保留。"
        : expansionStatus === "failed"
          ? `扩展查询失败（${expansionError?.code ?? "UPSTREAM_ERROR"}）：${expansionError?.message ?? "知乎搜索扩展不可用"}；原查询结果已完整保留。`
          : understanding.lowConfidence
            ? "未命中高置信专业词条，未发起扩展查询。"
            : "当前词条没有满足置信阈值且可直接检索的知识关系。";
  const expansion: SearchKnowledgeExpansion = {
    status: expansionStatus,
    query: understanding.expansionQuery,
    selectedTerms: understanding.selectedExpansionTerms,
    attemptedCalls,
    callLimit: 2,
    message: expansionMessage,
    ...(expansionError && expansionStatus === "failed"
      ? { errorCode: expansionError.code }
      : {}),
  };
  const knowledge: SearchKnowledgeMeta = {
    provider: provider.kind,
    explanation:
      "词义展开与探索意图由知因依据受控专业词条整理，不是知乎官方字段；原词、原始来源链接和内容字段保持不变。",
    normalizedQuery: understanding.normalizedQuery,
    matchedConcept: understanding.matchedConcept,
    aliases: understanding.aliases,
    relatedConcepts: understanding.relatedConcepts,
    intents: understanding.intents,
    primaryIntent: understanding.primaryIntent,
    lowConfidence: understanding.lowConfidence,
    expansion,
    sources: {
      originalReturned: original.items.length,
      expansionReturned: expansionItems.length,
      expansionAdded: merged.expansionAdded,
      mergedUnique: merged.items.length,
      originalCached: original.meta.cached,
      expansionCached: expansionResult?.meta.cached ?? null,
    },
    categories: merged.categories,
  };
  const combinedCached =
    original.meta.cached &&
    (expansionStatus !== "completed" || Boolean(expansionResult?.meta.cached));

  return {
    ...original,
    query: rawQuery.trim(),
    items: merged.items,
    meta: {
      ...original.meta,
      count: merged.items.length,
      cached: combinedCached,
      knowledge,
    },
  };
}
