export type TopicQuestionStatus = "精编探索树" | "来源探索";

export type TopicQuestionKind =
  | "现象探索"
  | "原理揭秘"
  | "历史溯源"
  | "未来想象"
  | "观点思辨";

export type TopicQuestion = {
  id: string;
  title: string;
  description: string;
  category: string;
  kind: TopicQuestionKind;
  tags: readonly string[];
  explorationAngles: readonly string[];
  href: string;
  status: TopicQuestionStatus;
};

export type TopicExplorationOrientation = {
  topicId: string;
  topicTitle: string;
  title: string;
  description: string;
  category: string;
  kind: TopicQuestionKind;
  tags: readonly string[];
  explorationAngles: readonly string[];
};

export type TopicCandidate = {
  title: string;
  decision: "selected" | "reserve" | "rejected";
  note?: string;
};

export type Topic = {
  slug: string;
  number: string;
  title: string;
  english: string;
  description: string;
  prompt: string;
  accent: string;
  candidates: readonly TopicCandidate[];
  questions: readonly TopicQuestion[];
};

type QuestionSeed = Omit<
  TopicQuestion,
  "href" | "status"
> & {
  status?: TopicQuestionStatus;
  href?: string;
};

function question(seed: QuestionSeed): TopicQuestion {
  const { href, status = "来源探索", ...rest } = seed;
  const topicHref =
    href ??
    `/explore?q=${encodeURIComponent(rest.title)}&topic=${encodeURIComponent(
      rest.id,
    )}`;

  return {
    ...rest,
    status,
    href: topicHref,
  };
}

function candidateLibrary(
  selected: readonly TopicQuestion[],
  extras: readonly TopicCandidate[],
): readonly TopicCandidate[] {
  return [
    ...selected.map(
      (item): TopicCandidate => ({
        title: item.title,
        decision: "selected",
      }),
    ),
    ...extras,
  ];
}

const technologyQuestions = [
  question({
    id: "tech-quantum-understanding",
    title: "人类真的理解量子力学吗？",
    description:
      "量子理论能精确预测实验结果，却仍让“理解”本身成为争议：理论正确，是否等于我们知道世界为什么如此。",
    category: "物理学",
    kind: "观点思辨",
    tags: ["量子力学", "科学解释", "物理哲学"],
    explorationAngles: ["预测能力与物理实在", "波粒二象性的不同解释", "科学理论中的“理解”标准"],
  }),
  question({
    id: "tech-cancer-cure",
    title: "为什么我们还没有治愈癌症？",
    description:
      "癌症不是一种单一疾病，而是许多细胞失控路径的集合。治疗难点同时来自生物异质性、早期发现与医疗可及性。",
    category: "生命科技",
    kind: "现象探索",
    tags: ["癌症", "精准医疗", "公共卫生"],
    explorationAngles: ["肿瘤异质性与耐药", "早筛和治疗的边界", "技术突破如何抵达患者"],
  }),
  question({
    id: "tech-fusion-energy",
    title: "可控核聚变离改变世界还有多远？",
    description:
      "聚变拥有近乎理想的燃料与低长寿命放射性优势，但从“点火”到稳定发电，还隔着材料、工程和成本三重门槛。",
    category: "能源技术",
    kind: "未来想象",
    tags: ["核聚变", "清洁能源", "工程系统"],
    explorationAngles: ["科学可行性与工程可行性", "材料寿命和能量净增益", "能源结构会被怎样改写"],
  }),
  question({
    id: "tech-agi-barrier",
    title: "通用人工智能为什么仍然难以实现？",
    description:
      "从擅长单项任务到在陌生环境中持续学习，通用智能面对的是迁移、因果、记忆与自主目标等一系列问题。",
    category: "人工智能",
    kind: "原理揭秘",
    tags: ["AGI", "机器学习", "认知架构"],
    explorationAngles: ["任务泛化与持续学习", "常识、因果和世界模型", "“通用”应如何被测量"],
  }),
  question({
    id: "tech-llm-thinking",
    title: "大语言模型是在“思考”还是预测下一个词？",
    description:
      "同一个系统既能给出连贯推理，也会生成自信的错误。争论的关键不在措辞，而在我们用什么标准定义理解与思考。",
    category: "人工智能",
    kind: "观点思辨",
    tags: ["大语言模型", "推理", "智能判准"],
    explorationAngles: ["下一词预测为何能产生推理", "幻觉与内部表征", "行为测试能否证明理解"],
  }),
  question({
    id: "tech-mars-civilization",
    title: "人类能在火星上建立长期文明吗？",
    description:
      "火星城市不只是火箭问题，还涉及辐射防护、封闭生态、生殖健康、治理制度与长期补给，是一项文明级工程。",
    category: "太空探索",
    kind: "未来想象",
    tags: ["火星", "航天", "生命支持"],
    explorationAngles: ["封闭生态与资源循环", "长期健康与代际繁衍", "地外社会如何治理"],
  }),
  question({
    id: "tech-internet-decentralized",
    title: "互联网最初为什么被设计成去中心化？",
    description:
      "早期网络把容错与互联放在中心控制之前。理解这段历史，有助于看清今天的平台集中并非互联网的必然终点。",
    category: "计算机史",
    kind: "历史溯源",
    tags: ["互联网史", "分布式网络", "平台权力"],
    explorationAngles: ["分组交换与单点故障", "研究网络的开放原则", "去中心化愿景为何发生转向"],
  }),
  question({
    id: "tech-autonomous-responsibility",
    title: "自动驾驶最先需要解决的是技术还是责任？",
    description:
      "自动驾驶必须在现实道路上分配风险。算法能否更安全，与事故应由谁负责，是两个相互约束却不同的问题。",
    category: "智能交通",
    kind: "观点思辨",
    tags: ["自动驾驶", "责任伦理", "交通治理"],
    explorationAngles: ["长尾场景与安全边界", "事故责任如何分配", "人机共驾中的信任"],
  }),
  question({
    id: "tech-mrna-vaccine",
    title: "mRNA 技术如何改变疫苗研发？",
    description:
      "mRNA 把“递送指令”与“生产蛋白”分开，使研发可以更快响应病原体，同时也带来稳定性、递送和监管的新问题。",
    category: "生命科技",
    kind: "原理揭秘",
    tags: ["mRNA", "疫苗", "生物技术"],
    explorationAngles: ["从基因序列到免疫反应", "快速迭代与冷链限制", "平台技术能走多远"],
  }),
  question({
    id: "tech-digital-twin-city",
    title: "数字孪生城市离现实还有多远？",
    description:
      "数字孪生试图在虚拟空间同步城市运行，但数据质量、模型误差和治理权限决定了它能否从大屏演示走向真实决策。",
    category: "未来城市",
    kind: "未来想象",
    tags: ["数字孪生", "城市计算", "模拟决策"],
    explorationAngles: ["城市数据如何实时更新", "模型误差与决策责任", "模拟能否替代真实试验"],
  }),
  question({
    id: "tech-memory-digitization",
    title: "人类的记忆可以被数字化保存吗？",
    description:
      "记录经历与复制记忆并不相同。即使能保存全部感官数据，记忆的选择、重构与意义仍属于高度个人化的过程。",
    category: "认知科技",
    kind: "观点思辨",
    tags: ["记忆", "脑机接口", "数字身份"],
    explorationAngles: ["记录数据与主观记忆", "身份连续性的判准", "数字副本应拥有什么权利"],
  }),
  question({
    id: "tech-bioprinting-organs",
    title: "生物打印离“打印器官”还有多远？",
    description:
      "把细胞逐层打印出来只是第一步。血管网络、免疫排斥、长期功能和规模化制造，才决定器官打印能否进入临床。",
    category: "生命科技",
    kind: "原理揭秘",
    tags: ["生物打印", "再生医学", "器官移植"],
    explorationAngles: ["细胞与支架如何协同", "血管化为何困难", "临床试验和伦理门槛"],
  }),
] as const;

const educationQuestions = [
  question({
    id: "edu-ai-teacher",
    title: "AI 会取代教师吗？",
    description:
      "AI 能承担讲解、批改与个性化练习，却难以独立承担关系、判断和学校中的公共责任。需要拆开的是任务，而非整份职业。",
    category: "教育技术",
    kind: "观点思辨",
    tags: ["人工智能", "教师职业", "学校功能"],
    href: "/question/ai-teacher?q=AI%20%E4%BC%9A%E5%8F%96%E4%BB%A3%E6%95%99%E5%B8%88%E5%90%97",
    status: "精编探索树",
    explorationAngles: ["可被自动化的教学任务", "情感支持与教育关系", "学校承担的社会功能"],
  }),
  question({
    id: "edu-online-education",
    title: "在线教育真正解决了什么？",
    description:
      "在线教育扩大了资源触达，却不会自动带来学习发生。内容、互动、反馈与自我管理共同决定它的真实价值。",
    category: "在线学习",
    kind: "现象探索",
    tags: ["在线教育", "教育公平", "学习反馈"],
    explorationAngles: ["资源可及性与学习完成率", "异步学习中的反馈", "数字鸿沟的新形态"],
  }),
  question({
    id: "edu-generative-ai-thinking",
    title: "生成式 AI 会让学生失去独立思考吗？",
    description:
      "工具会改变思考的入口。风险不只在于拿到答案，更在于学生是否仍经历提问、验证、表达与承担判断的过程。",
    category: "学习科学",
    kind: "观点思辨",
    tags: ["生成式 AI", "批判性思维", "学习评价"],
    explorationAngles: ["认知外包与思维负荷", "用 AI 学习的不同方式", "评价方式如何随之改变"],
  }),
  question({
    id: "edu-understanding-vs-learning",
    title: "为什么“听懂了”不等于“学会了”？",
    description:
      "课堂中的流畅感容易让人高估掌握程度。真正的学习需要提取、迁移与纠错，而不仅是理解一个熟悉例子。",
    category: "认知科学",
    kind: "原理揭秘",
    tags: ["认知错觉", "知识迁移", "学习评价"],
    explorationAngles: ["熟悉感与掌握感的差别", "检索练习为何有效", "迁移到新情境的条件"],
  }),
  question({
    id: "edu-spacing-effect",
    title: "间隔重复为什么比临时突击更有效？",
    description:
      "遗忘并非学习的反面。适当拉开复习间隔，会迫使大脑重新提取，从而形成更稳定的长期记忆。",
    category: "学习科学",
    kind: "原理揭秘",
    tags: ["间隔重复", "记忆", "学习方法"],
    explorationAngles: ["遗忘曲线与复习时机", "提取难度为何帮助记忆", "不同知识的间隔策略"],
  }),
  question({
    id: "edu-exam-forgetting",
    title: "为什么考试前会忘记已经学会的内容？",
    description:
      "紧张、睡眠不足与检索线索变化都可能让熟悉知识突然无法调取。问题可能出在提取，而不一定是没有学过。",
    category: "学习科学",
    kind: "现象探索",
    tags: ["考试焦虑", "记忆提取", "压力"],
    explorationAngles: ["压力如何影响工作记忆", "检索线索与环境变化", "模拟考试能否降低遗忘"],
  }),
  question({
    id: "edu-admission-systems",
    title: "为什么不同国家的大学入学制度差异如此大？",
    description:
      "考试、推荐、面试与配额背后，是各国对公平、能力、资源分配和大学自治的不同理解。",
    category: "教育制度",
    kind: "历史溯源",
    tags: ["大学招生", "教育公平", "制度比较"],
    explorationAngles: ["统一考试与综合评价", "地区配额和机会公平", "制度如何回应社会分层"],
  }),
  question({
    id: "edu-class-size",
    title: "班级规模真的越小越好吗？",
    description:
      "小班提供更多互动空间，但效果取决于教师如何使用课堂时间。仅缩小人数，并不会自动改变教学。",
    category: "教学研究",
    kind: "观点思辨",
    tags: ["班级规模", "课堂互动", "教育投入"],
    explorationAngles: ["师生互动时间", "教学方式的中介作用", "小班制的教育成本"],
  }),
  question({
    id: "edu-project-learning",
    title: "项目式学习为什么难以在普通课堂普及？",
    description:
      "真实项目能连接知识与世界，却对教师协作、评价体系和课时组织提出更高要求。理念成立，不等于容易复制。",
    category: "教学创新",
    kind: "现象探索",
    tags: ["项目式学习", "课程设计", "教学评价"],
    explorationAngles: ["项目与基础知识的连接", "教师协作和课时限制", "过程性评价如何落地"],
  }),
  question({
    id: "edu-paper-vs-screen",
    title: "阅读纸书和电子书，大脑处理信息的方式一样吗？",
    description:
      "介质会改变注意力、空间定位与自我调节。差异并非简单的纸优屏劣，而取决于文本类型、阅读目标和设备环境。",
    category: "阅读认知",
    kind: "原理揭秘",
    tags: ["数字阅读", "阅读理解", "注意力"],
    explorationAngles: ["页面空间与内容定位", "多任务干扰和注意力", "深浅阅读的适用场景"],
  }),
  question({
    id: "edu-child-questions",
    title: "为什么孩子的问题会随着年龄减少？",
    description:
      "提问减少可能来自知识增加，也可能来自对评价的顾虑。一个环境是否鼓励不知道，直接影响好奇心能否持续。",
    category: "认知发展",
    kind: "现象探索",
    tags: ["好奇心", "儿童发展", "课堂文化"],
    explorationAngles: ["知识增长与问题结构", "同伴评价和提问意愿", "学校如何保护好奇心"],
  }),
  question({
    id: "edu-vocational-status",
    title: "职业教育为什么长期被认为“低人一等”？",
    description:
      "职业教育的地位不只是教学问题，还与学历筛选、产业岗位、家庭期待和技能评价制度紧紧相连。",
    category: "职业教育",
    kind: "历史溯源",
    tags: ["职业教育", "学历社会", "技能评价"],
    explorationAngles: ["学历制度如何塑造声望", "技能人才的市场价值", "产教融合的现实障碍"],
  }),
] as const;

const cultureQuestions = [
  question({
    id: "culture-flood-myths",
    title: "为什么不同文明都发展出“洪水传说”？",
    description:
      "相似故事未必来自同一次事件。河水泛滥、口述传播与共同叙事功能，都可能让不同社会形成近似的记忆。",
    category: "神话研究",
    kind: "观点思辨",
    tags: ["洪水神话", "比较文化", "古代记忆"],
    explorationAngles: ["环境经验与神话母题", "口述传播的共同结构", "相似不等于同源"],
  }),
  question({
    id: "culture-writing-abstraction",
    title: "文字如何从图画变成抽象符号？",
    description:
      "从记账符号到能够表达语法关系，文字经历了漫长的抽象过程。它记录语言，也反过来改变组织形式。",
    category: "文字史",
    kind: "历史溯源",
    tags: ["文字起源", "符号", "文明史"],
    explorationAngles: ["象形符号如何表意", "记账需求与文字演化", "书写技术如何影响社会"],
  }),
  question({
    id: "culture-river-cities",
    title: "为什么最早的城市多出现在大河附近？",
    description:
      "河流提供灌溉、运输和聚落连接，但洪水与疾病也构成风险。早期城市是资源机会与治理能力共同作用的产物。",
    category: "城市文明",
    kind: "历史溯源",
    tags: ["早期城市", "大河文明", "聚落"],
    explorationAngles: ["灌溉与剩余粮食", "水运和区域交换", "治水如何催生组织权力"],
  }),
  question({
    id: "culture-dialect-loss",
    title: "方言消失会带走什么？",
    description:
      "方言不只是发音差异，还保存地方知识、身份与表达方式。消失的是一种社区理解世界的具体纹理。",
    category: "语言文化",
    kind: "观点思辨",
    tags: ["方言", "语言多样性", "地方知识"],
    explorationAngles: ["语言中的地方经验", "身份认同与代际传承", "数字化能否保存活语言"],
  }),
  question({
    id: "culture-festivals-consumption",
    title: "节日为什么会从农事节令变成消费狂欢？",
    description:
      "节日的功能从标记季节与共同体生活，逐渐扩展到商业传播。传统并不会消失，而会在消费场景中被重新编排。",
    category: "民俗",
    kind: "历史溯源",
    tags: ["节日", "民俗变迁", "消费文化"],
    explorationAngles: ["节令与农业节奏", "礼物和商业传播", "传统如何被重新发明"],
  }),
  question({
    id: "culture-artifact-restoration",
    title: "出土文物应该修复如新，还是保留时间痕迹？",
    description:
      "修复既关乎材料与工艺，也关乎我们如何理解真实。完整、可读与历史痕迹之间往往无法同时最大化。",
    category: "文物保护",
    kind: "观点思辨",
    tags: ["文物保护", "修复伦理", "博物馆"],
    explorationAngles: ["最小干预与可逆修复", "公众观看与历史真实", "数字化还原的边界"],
  }),
  question({
    id: "culture-silk-road",
    title: "丝绸之路真的是一条“路”吗？",
    description:
      "“丝绸之路”更像一张跨越绿洲、草原与海洋的交换网络。货物、宗教、技术和疾病沿不同路径流动。",
    category: "文明交流",
    kind: "观点思辨",
    tags: ["丝绸之路", "跨文化交流", "贸易网络"],
    explorationAngles: ["陆路与海路的网络结构", "商品之外的知识传播", "命名如何塑造历史想象"],
  }),
  question({
    id: "culture-myth-structure",
    title: "为什么相隔遥远的神话会有相似结构？",
    description:
      "相似叙事可能来自共同源流、传播接触，也可能来自人类社会对出生、死亡和秩序的共同经验。",
    category: "神话比较",
    kind: "原理揭秘",
    tags: ["神话学", "叙事结构", "文化传播"],
    explorationAngles: ["母题与叙事功能", "迁徙传播的可能路径", "相似结构的解释陷阱"],
  }),
  question({
    id: "culture-translation-fidelity",
    title: "翻译为什么总在“忠实”和“优美”之间摇摆？",
    description:
      "语言承载节奏、典故和文化关系。译者既要保留原文结构，也要让译文在目标语言中真正成立。",
    category: "翻译",
    kind: "观点思辨",
    tags: ["翻译", "语言差异", "文本传播"],
    explorationAngles: ["字面忠实与效果忠实", "不可译的经验", "译者如何显露或隐身"],
  }),
  question({
    id: "culture-museum-memory",
    title: "博物馆如何决定哪些记忆值得保存？",
    description:
      "收藏、展陈与说明文字共同塑造公共记忆。选择保存什么，本身就是关于身份与权力的持续判断。",
    category: "博物馆学",
    kind: "观点思辨",
    tags: ["博物馆", "公共记忆", "策展"],
    explorationAngles: ["收藏标准和历史空缺", "展陈叙事的取舍", "观众如何参与解释"],
  }),
  question({
    id: "culture-chinese-characters",
    title: "汉字为什么能延续数千年？",
    description:
      "表意传统、书写教育、政治统一与技术适配共同维系了汉字。延续并不意味着不变，而是在变化中保持可识别。",
    category: "文字史",
    kind: "历史溯源",
    tags: ["汉字", "书写传统", "文明延续"],
    explorationAngles: ["字形与语音的关系", "科举和书写教育", "印刷与数字输入的影响"],
  }),
  question({
    id: "culture-diaspora-food",
    title: "饮食传统如何在移民中重新发明？",
    description:
      "移民餐桌既保留故乡记忆，也适应当地食材和顾客。所谓“正宗”，常常是在迁移中不断协商的结果。",
    category: "饮食文化",
    kind: "现象探索",
    tags: ["移民文化", "饮食传统", "身份认同"],
    explorationAngles: ["食材替代与味觉记忆", "社区与商业的双重需求", "“正宗”由谁定义"],
  }),
] as const;

const societyQuestions = [
  question({
    id: "society-crowding-isolation",
    title: "为什么大城市越拥挤，人与人却越疏离？",
    description:
      "高密度并不自动产生社区。通勤、流动性与陌生人社会让接触更多，也让稳定关系需要更高成本。",
    category: "城市社会",
    kind: "现象探索",
    tags: ["城市生活", "社会疏离", "公共空间"],
    explorationAngles: ["密度与关系网络", "通勤如何切割时间", "公共空间能否重建连接"],
  }),
  question({
    id: "society-young-marriage",
    title: "年轻人为什么不愿意结婚？",
    description:
      "婚姻选择连接着收入、住房、照护分工、家庭期待与个人自由。把它只看成观念变化，会漏掉现实约束。",
    category: "家庭人口",
    kind: "现象探索",
    tags: ["婚姻", "人口结构", "住房"],
    explorationAngles: ["经济压力与生活成本", "性别分工和家庭角色", "制度与个人偏好如何互动"],
  }),
  question({
    id: "society-adult-friendship",
    title: "为什么越长大越难交到朋友？",
    description:
      "成年友谊依赖偶遇、共同经历和持续投入。时间碎片化与角色增多，会提高关系从熟悉走向亲密的门槛。",
    category: "社会关系",
    kind: "原理揭秘",
    tags: ["友谊", "成年生活", "社会网络"],
    explorationAngles: ["共同经历与重复接触", "时间与角色冲突", "亲密关系的脆弱性"],
  }),
  question({
    id: "society-working-age",
    title: "老龄化社会如何重新定义“工作年龄”？",
    description:
      "退休制度诞生于特定人口与产业条件。寿命延长、劳动形态变化与照护需求，正在让固定年龄边界失去适配性。",
    category: "人口结构",
    kind: "历史溯源",
    tags: ["老龄化", "退休制度", "劳动参与"],
    explorationAngles: ["退休年龄的制度来源", "健康寿命与就业能力", "代际照护和劳动分配"],
  }),
  question({
    id: "society-platform-freedom",
    title: "平台经济为什么让工作更自由也更不稳定？",
    description:
      "平台降低了接活门槛，也把定价、评价和流量权力集中起来。自由来自选择，风险则被重新分配给个体。",
    category: "劳动经济",
    kind: "观点思辨",
    tags: ["平台经济", "零工劳动", "社会保障"],
    explorationAngles: ["算法派单与议价能力", "收入波动和风险承担", "劳动关系如何认定"],
  }),
  question({
    id: "society-easterlin-paradox",
    title: "为什么收入提高后幸福感没有同步上升？",
    description:
      "收入能缓解匮乏，但比较基准也会随周围环境变化。绝对生活改善与相对位置感并不总朝同一方向。",
    category: "幸福感",
    kind: "原理揭秘",
    tags: ["收入", "幸福研究", "社会比较"],
    explorationAngles: ["基本需求与边际感受", "社会比较和参照群体", "经济增长之外的公共目标"],
  }),
  question({
    id: "society-filter-bubble",
    title: "算法推荐会加深社会分歧吗？",
    description:
      "推荐系统会放大兴趣与互动，但分歧也来自制度、身份和媒体生态。算法是放大器，未必是唯一源头。",
    category: "传播社会",
    kind: "观点思辨",
    tags: ["推荐算法", "信息茧房", "公共讨论"],
    explorationAngles: ["个性化与共同信息空间", "互动激励如何放大冲突", "平台治理的可行边界"],
  }),
  question({
    id: "society-urban-renewal",
    title: "为什么城市更新常以牺牲原有社区为代价？",
    description:
      "更新提高土地价值，也可能让原有居民失去熟悉的网络。经济增长、居住安置与地方记忆需要被同时衡量。",
    category: "城市治理",
    kind: "现象探索",
    tags: ["城市更新", "社区", "空间正义"],
    explorationAngles: ["地价与居民迁移", "社区网络的社会价值", "参与式更新如何可能"],
  }),
  question({
    id: "society-ubi",
    title: "全民基本收入能应对技术性失业吗？",
    description:
      "基本收入能提供底线保障，却无法自动创造意义、公共服务和机会。它回应的是分配问题，而非全部就业问题。",
    category: "公共政策",
    kind: "观点思辨",
    tags: ["基本收入", "技术性失业", "社会保障"],
    explorationAngles: ["无条件现金的保障效果", "财政成本与替代政策", "工作意义和机会供给"],
  }),
  question({
    id: "society-public-strangers",
    title: "为什么公共空间里的陌生人越来越沉默？",
    description:
      "信任、手机、城市设计和风险感知共同改变公共互动。陌生人社会的低摩擦，也可能以公共生活变薄为代价。",
    category: "公共关系",
    kind: "现象探索",
    tags: ["陌生人社会", "公共空间", "社会信任"],
    explorationAngles: ["公共空间的可停留性", "风险感知与责任扩散", "日常礼遇如何维持信任"],
  }),
  question({
    id: "society-policy-local",
    title: "为什么同一项政策在不同城市效果不同？",
    description:
      "政策通过地方财政、人口结构、执行能力和既有网络落地。纸面规则相同，不代表现实作用机制相同。",
    category: "公共治理",
    kind: "原理揭秘",
    tags: ["政策执行", "地方治理", "制度条件"],
    explorationAngles: ["财政与执行能力差异", "地方利益相关者", "试点与复制条件"],
  }),
  question({
    id: "society-livable-city",
    title: "如何衡量一座城市是否宜居？",
    description:
      "平均收入、绿地数量或通勤时间都不足以概括宜居。不同年龄、收入与身体条件的人，对城市有不同答案。",
    category: "城市规划",
    kind: "观点思辨",
    tags: ["宜居城市", "通勤", "公共服务"],
    explorationAngles: ["指标与真实生活体验", "住房、医疗和交通可及性", "谁的宜居被优先考虑"],
  }),
] as const;

const lifeQuestions = [
  question({
    id: "life-night-rumination",
    title: "为什么人会在深夜反复想到负面事情？",
    description:
      "疲劳、缺乏外界干扰和生理节律变化，都可能让反刍思维更容易占据注意力。夜间情绪并非只是“想太多”。",
    category: "心理现象",
    kind: "现象探索",
    tags: ["反刍思维", "睡眠", "情绪"],
    explorationAngles: ["疲劳与情绪调节", "夜间注意力环境", "反刍和睡眠如何互相强化"],
  }),
  question({
    id: "life-sleep-sweet",
    title: "睡眠不足为什么会让甜食更有吸引力？",
    description:
      "缺觉会改变饥饿激素、奖励敏感性与决策控制。对高热量食物的渴望，可能是身体试图快速补充能量的反应。",
    category: "生理科学",
    kind: "原理揭秘",
    tags: ["睡眠不足", "食欲", "奖励系统"],
    explorationAngles: ["激素与饥饿信号", "大脑奖励敏感性", "睡眠和长期代谢健康"],
  }),
  question({
    id: "life-smell-memory",
    title: "为什么我们会对熟悉的气味产生强烈记忆？",
    description:
      "嗅觉与情绪、记忆脑区有紧密连接。一种气味常能带回场景与感受，却未必能准确还原事实。",
    category: "感知科学",
    kind: "原理揭秘",
    tags: ["嗅觉", "自传体记忆", "情绪"],
    explorationAngles: ["气味与情绪脑区", "记忆的生动和准确", "嗅觉为何难以命名"],
  }),
  question({
    id: "life-indoor-plants",
    title: "室内植物真的能显著改善空气质量吗？",
    description:
      "植物能吸收部分物质，但室内换气速度和污染源强度通常更关键。小盆栽的净化能力容易被实验条件放大。",
    category: "环境科学",
    kind: "观点思辨",
    tags: ["室内空气", "植物", "通风"],
    explorationAngles: ["实验箱与真实房间差异", "通风和污染源控制", "植物带来的其他环境价值"],
  }),
  question({
    id: "life-caffeine-sleep",
    title: "咖啡因为什么让人清醒，却不能替代睡眠？",
    description:
      "咖啡因会阻断困倦信号，却没有完成睡眠中的修复工作。清醒感提高，反应和记忆仍可能受睡眠债影响。",
    category: "生理科学",
    kind: "原理揭秘",
    tags: ["咖啡因", "腺苷", "睡眠债"],
    explorationAngles: ["腺苷受体与困意", "主观清醒和实际表现", "代谢差异与摄入时机"],
  }),
  question({
    id: "life-cats-boxes",
    title: "猫为什么喜欢纸箱？",
    description:
      "纸箱提供躲避、温度与可控边界。看似简单的偏好，同时连接动物安全感、体温调节和环境压力。",
    category: "动物行为",
    kind: "现象探索",
    tags: ["猫行为", "安全感", "动物心理"],
    explorationAngles: ["躲藏和压力缓解", "纸箱的保温性能", "环境丰富度与选择权"],
  }),
  question({
    id: "life-petrichor",
    title: "雨后的空气为什么闻起来更清新？",
    description:
      "“雨后气味”来自土壤、植物和空气反应的混合物。嗅觉把复杂化学信号压缩成一种熟悉的环境印象。",
    category: "自然现象",
    kind: "原理揭秘",
    tags: ["雨后气味", "土壤", "嗅觉"],
    explorationAngles: ["土臭素与植物气味", "雨滴如何释放气溶胶", "气味为何唤起环境感"],
  }),
  question({
    id: "life-deja-vu",
    title: "为什么人会产生“似曾相识”的感觉？",
    description:
      "熟悉感与真实记忆并非同一系统。短暂错配可能让人感到“经历过”，却无法指出具体时间与地点。",
    category: "认知心理",
    kind: "现象探索",
    tags: ["似曾相识", "记忆错觉", "熟悉感"],
    explorationAngles: ["熟悉与回忆的分离", "场景匹配的错觉", "癫痫和健康人群的差异"],
  }),
  question({
    id: "life-habit-formation",
    title: "一个新习惯到底需要多久才能形成？",
    description:
      "“21 天”是流传很广的简化说法。习惯形成速度取决于行为复杂度、语境稳定性和奖励反馈。",
    category: "行为科学",
    kind: "观点思辨",
    tags: ["习惯", "行为改变", "21 天"],
    explorationAngles: ["自动化的形成过程", "线索、行为与奖励", "平均天数掩盖的个体差异"],
  }),
  question({
    id: "life-microwave-cold-center",
    title: "微波炉为什么常把食物加热得外热内冷？",
    description:
      "微波在不同食材中的穿透和吸收并不均匀。形状、含水率、摆放方式与静置时间都会影响最终温度。",
    category: "物理原理",
    kind: "原理揭秘",
    tags: ["微波炉", "介电加热", "热传导"],
    explorationAngles: ["水分子与介电加热", "热点和冷点如何形成", "静置为何能让温度均衡"],
  }),
  question({
    id: "life-decision-fatigue",
    title: "人在疲惫时为什么更容易做错决定？",
    description:
      "长时间选择会消耗控制资源，让人更依赖捷径和即时奖励。疲惫并不只降低速度，也改变决策方式。",
    category: "决策科学",
    kind: "原理揭秘",
    tags: ["决策疲劳", "自我控制", "认知资源"],
    explorationAngles: ["控制资源与捷径", "损失厌恶和即时奖励", "重要决定应如何安排时机"],
  }),
  question({
    id: "life-thermoregulation",
    title: "为什么冷的时候会发抖、热的时候会出汗？",
    description:
      "发抖和出汗都是体温调节的执行手段。身体努力维持核心温度，却会以消耗能量和流失水分作为代价。",
    category: "生理调节",
    kind: "原理揭秘",
    tags: ["体温调节", "发抖", "出汗"],
    explorationAngles: ["核心体温与传感器", "产热和散热的路径", "环境湿度如何改变体感"],
  }),
] as const;

const artQuestions = [
  question({
    id: "art-revaluation",
    title: "为什么同一幅画会在不同时代被重新评价？",
    description:
      "艺术价值不是固定标签。观看方式、市场、批评语言和社会议题变化，都会让旧作品显现新意义。",
    category: "艺术史",
    kind: "观点思辨",
    tags: ["艺术评价", "艺术史", "审美变化"],
    explorationAngles: ["作品与时代语境", "批评和市场的作用", "经典如何被重新发现"],
  }),
  question({
    id: "art-perspective",
    title: "透视法如何改变西方绘画？",
    description:
      "线性透视把观看者安置在稳定视点，改变空间、比例与叙事方式。它并非“更真实”，而是一套强大的视觉约定。",
    category: "绘画",
    kind: "历史溯源",
    tags: ["透视法", "文艺复兴", "视觉空间"],
    explorationAngles: ["消失点与观看位置", "绘画空间的秩序", "非透视传统的真实性"],
  }),
  question({
    id: "art-architecture-feeling",
    title: "建筑为什么会让人感到庄严或轻盈？",
    description:
      "尺度、比例、材质、光线与结构共同塑造身体感受。建筑的“情绪”来自可测量的空间关系，也来自文化记忆。",
    category: "建筑",
    kind: "原理揭秘",
    tags: ["建筑感知", "比例", "光影"],
    explorationAngles: ["尺度与人的身体", "材料和结构暗示重量", "光线如何组织情绪"],
  }),
  question({
    id: "art-design-desire",
    title: "好设计应该解决问题，还是制造欲望？",
    description:
      "设计既改善使用，也参与塑造需求和身份。判断好坏，需要同时看功能、意义与它带来的行为后果。",
    category: "设计",
    kind: "观点思辨",
    tags: ["工业设计", "欲望", "可用性"],
    explorationAngles: ["可用性的多重标准", "品牌和身份表达", "设计伦理与计划性淘汰"],
  }),
  question({
    id: "art-sad-chords",
    title: "为什么有些和弦听起来忧伤？",
    description:
      "音程、调式、声部进行和文化经验共同影响情绪。和弦不会天然携带一种意义，但听觉会学习并期待某种走向。",
    category: "音乐",
    kind: "原理揭秘",
    tags: ["和弦", "音乐认知", "情绪"],
    explorationAngles: ["音程的紧张与解决", "音乐期待如何形成", "文化经验与情绪标签"],
  }),
  question({
    id: "art-photography-truth",
    title: "照片真的比绘画更接近“真实”吗？",
    description:
      "摄影记录光线，却不等于中立复制。取景、时机、镜头、后期与用途共同决定照片如何叙述现实。",
    category: "摄影",
    kind: "观点思辨",
    tags: ["摄影", "真实性", "视觉叙事"],
    explorationAngles: ["机械记录与人为选择", "新闻摄影的证据边界", "镜头语言如何塑造判断"],
  }),
  question({
    id: "art-museum-white-wall",
    title: "博物馆的白墙如何影响我们看艺术？",
    description:
      "白墙看似中性，却建立了现代美术馆的观看秩序。它隔离日常环境，也暗示作品应当被安静、专注地观看。",
    category: "博物馆学",
    kind: "历史溯源",
    tags: ["白立方", "展览设计", "观看方式"],
    explorationAngles: ["白立方空间的历史", "展签和动线如何解释作品", "沉浸式布展的另一种观看"],
  }),
  question({
    id: "art-modern-art",
    title: "为什么现代艺术看起来“谁都能画”？",
    description:
      "现代艺术改变了“技巧展示”的规则，把观念、选择和语境推到前台。看懂它需要追问作品改变了什么。",
    category: "现代艺术",
    kind: "观点思辨",
    tags: ["现代艺术", "观念艺术", "艺术定义"],
    explorationAngles: ["技巧与观念的分工", "现成品为何成为艺术", "机构如何赋予作品意义"],
  }),
  question({
    id: "art-beat-movement",
    title: "音乐节拍为什么会让人不由自主地律动？",
    description:
      "节拍让大脑形成可预测的时间结构，身体运动又与听觉和奖励系统相连。律动既是感知，也是参与。",
    category: "音乐认知",
    kind: "原理揭秘",
    tags: ["节拍", "身体律动", "音乐感知"],
    explorationAngles: ["预测与节奏感", "听觉运动耦合", "不同文化中的节奏习惯"],
  }),
  question({
    id: "art-landmark-branding",
    title: "城市地标是在表达城市，还是在制造品牌？",
    description:
      "地标承担公共记忆、城市定位与旅游传播。三者并不冲突，但过度追求识别度可能牺牲真实生活。",
    category: "城市设计",
    kind: "观点思辨",
    tags: ["城市地标", "品牌", "公共空间"],
    explorationAngles: ["地标与城市身份", "图像传播和旅游经济", "公共空间的实际使用"],
  }),
  question({
    id: "art-classical-revival",
    title: "古典建筑为什么不断被现代建筑引用？",
    description:
      "柱式、比例和纪念性提供稳定视觉语言，也携带权力与历史联想。引用古典，可能是继承，也可能是重新解释。",
    category: "建筑史",
    kind: "历史溯源",
    tags: ["古典建筑", "现代建筑", "建筑语言"],
    explorationAngles: ["古典形式的象征力量", "现代主义为何先反叛", "历史引用和在地转译"],
  }),
  question({
    id: "art-ai-art",
    title: "AI 生成的图像算艺术吗？",
    description:
      "生成工具降低了图像生产门槛，但艺术仍涉及意图、判断、署名与语境。争论的焦点是创作主体如何被理解。",
    category: "数字艺术",
    kind: "观点思辨",
    tags: ["AI 艺术", "创作主体", "版权"],
    explorationAngles: ["提示词与作者意图", "训练数据和原创性", "机构、市场和艺术定义"],
  }),
] as const;

export const topics: readonly Topic[] = [
  {
    slug: "science-world",
    number: "01",
    title: "科技",
    english: "TECHNOLOGY & THE WORLD",
    description:
      "从物质规律到智能系统，理解正在改变世界的技术，也理解每项技术背后的边界与代价。",
    prompt: "世界如何运转，技术又如何改变我们认识世界的方式？",
    accent: "#a9c8e8",
    questions: technologyQuestions,
    candidates: candidateLibrary(technologyQuestions, [
      { title: "量子计算机何时能超越经典计算机？", decision: "reserve", note: "工程节点变化快，需要更明确的判定标准。" },
      { title: "太空电梯为什么仍停留在设想？", decision: "reserve", note: "跨材料、轨道工程与安全治理，适合后续扩展。" },
      { title: "芯片制程的极限究竟在哪里？", decision: "reserve", note: "技术纵深足够，但容易被短期产业新闻主导。" },
      { title: "脑机接口会改变“人”的定义吗？", decision: "reserve", note: "与数字记忆题部分重叠，留作技术成熟后再策展。" },
      { title: "可重复使用火箭改变了什么？", decision: "reserve", note: "兼顾航天与产业，但问题可进一步收窄。" },
      { title: "机器人一定要长得像人吗？", decision: "reserve", note: "适合作为人机交互专题，暂未纳入首轮正式题单。" },
      { title: "AI 未来会消灭人类吗？", decision: "rejected", note: "过度宏大且容易滑向情绪化推测，缺少可检验的问题边界。" },
      { title: "为什么电脑会卡顿？", decision: "rejected", note: "偏基础排障，跨学科展开空间有限。" },
    ]),
  },
  {
    slug: "education-growth",
    number: "02",
    title: "教育",
    english: "LEARNING & EDUCATION",
    description:
      "从认知规律到学校制度，理解人如何学习、技术如何进入课堂，以及教育如何塑造机会。",
    prompt: "学习真正发生时，究竟是谁、在哪里、以什么方式发生了变化？",
    accent: "#d8c18d",
    questions: educationQuestions,
    candidates: candidateLibrary(educationQuestions, [
      { title: "学习风格真的存在吗？", decision: "reserve", note: "证据讨论丰富，可与个体差异连成专题。" },
      { title: "标准化考试能测出创造力吗？", decision: "reserve", note: "需要先界定创造力的测量维度。" },
      { title: "学校应该禁止手机吗？", decision: "reserve", note: "现实关联强，但容易受当地政策与热点影响。" },
      { title: "大学排名改变了高等教育吗？", decision: "reserve", note: "制度、声誉与评价研究价值高，留作比较专题。" },
      { title: "手写笔记比打字更有利于记忆吗？", decision: "reserve", note: "与阅读介质题相邻，避免首轮重复。" },
      { title: "为什么很多人毕业后停止学习？", decision: "reserve", note: "可拓展为成人学习与工作环境问题。" },
      { title: "如何快速提高成绩？", decision: "rejected", note: "偏短期技巧与结果承诺，不适合长期问题博物馆。" },
      { title: "为什么学习很痛苦？", decision: "rejected", note: "表述过度概括，容易把复杂处境压缩成情绪判断。" },
    ]),
  },
  {
    slug: "culture-entertainment",
    number: "03",
    title: "文化",
    english: "CULTURE & MEMORY",
    description:
      "沿着文字、神话、节日、语言与移民经验，观察文化如何被保存、传播、改写和重新发明。",
    prompt: "我们从过去继承的，究竟是事实、记忆，还是讲述它们的方式？",
    accent: "#c9afe8",
    questions: cultureQuestions,
    candidates: candidateLibrary(cultureQuestions, [
      { title: "经典作品为什么会一直被重读？", decision: "reserve", note: "原有优质题，但评价机制与艺术题存在边界重叠。" },
      { title: "口述传统如何保存历史？", decision: "reserve", note: "与文字史、神话传播形成良好后续路线。" },
      { title: "为什么古代帝国都重视修史？", decision: "reserve", note: "适合扩展为历史叙事与权力专题。" },
      { title: "语言会塑造思维方式吗？", decision: "reserve", note: "议题经典，需避免简单决定论。" },
      { title: "地名保留了多少历史信息？", decision: "reserve", note: "地图交互适配度高，可作为地方文化专题。" },
      { title: "文明交流是否必然带来文化同质化？", decision: "reserve", note: "与丝绸之路题相关，先保留为后续辩题。" },
      { title: "历史上最伟大的文明是哪一个？", decision: "rejected", note: "预设单一排名标准，难以形成公平、可验证的比较。" },
      { title: "外国人怎么看待中国文化？", decision: "rejected", note: "对象过于宽泛，容易把多元群体误写成统一声音。" },
    ]),
  },
  {
    slug: "society-relationship",
    number: "04",
    title: "社会",
    english: "SOCIETY & PUBLIC LIFE",
    description:
      "从亲密关系到城市治理，理解个人选择如何被人口、经济、制度与公共空间共同塑造。",
    prompt: "我们的选择，有多少真正属于自己？",
    accent: "#d7b3c9",
    questions: societyQuestions,
    candidates: candidateLibrary(societyQuestions, [
      { title: "延迟退休会影响谁？", decision: "reserve", note: "与老龄化和工作年龄高度相关，宜做同一专题纵深。" },
      { title: "为什么现代社会离婚率上升？", decision: "reserve", note: "需要同时处理制度、寿命与性别角色，避免单一归因。" },
      { title: "社会信用体系应该如何划定边界？", decision: "reserve", note: "涉及法律与技术治理，需稳定的制度背景资料。" },
      { title: "为什么城市地铁线路规划如此复杂？", decision: "reserve", note: "地图和系统模型适配度高，适合后续互动专题。" },
      { title: "为什么新闻报道更关注冲突？", decision: "reserve", note: "可连接传播机制与公共议题，但易被短期事件牵引。" },
      { title: "公共危机中，专家意见为何会被质疑？", decision: "reserve", note: "需要可靠事件证据，暂不绑定具体案例。" },
      { title: "穷人为什么穷？", decision: "rejected", note: "表述简化归因，容易忽略结构、机会与个体差异。" },
      { title: "为什么现在的人越来越冷漠？", decision: "rejected", note: "把复杂变化写成整体判断，缺少可核验边界。" },
    ]),
  },
  {
    slug: "life-consumption",
    number: "05",
    title: "生活",
    english: "DAILY SCIENCE & EXPERIENCE",
    description:
      "从睡眠、气味、记忆到厨房里的物理现象，用科学解释日常经验，也承认解释的适用条件。",
    prompt: "那些最熟悉的日常，为什么仍然值得重新追问？",
    accent: "#e4c99e",
    questions: lifeQuestions,
    candidates: candidateLibrary(lifeQuestions, [
      { title: "为什么人打哈欠会传染？", decision: "reserve", note: "现象鲜明，但可展开深度略小于正式题。" },
      { title: "为什么梦醒来后很快忘记？", decision: "reserve", note: "可与睡眠、记忆系列形成连续路线。" },
      { title: "为什么噪声会影响专注？", decision: "reserve", note: "适合作为感官环境与学习的交叉专题。" },
      { title: "运动后为什么心情会变好？", decision: "reserve", note: "证据丰富，需要区分短期情绪与长期效果。" },
      { title: "为什么月亮的颜色会变化？", decision: "reserve", note: "适合视觉与大气光学互动演示。" },
      { title: "为什么某些食物加热后更甜？", decision: "reserve", note: "与微波炉题相邻，暂留作厨房化学系列。" },
      { title: "怎样睡得更香？", decision: "rejected", note: "偏生活建议，缺少多角度知识争议。" },
      { title: "人为什么会做梦？", decision: "rejected", note: "过于宽泛，容易混入多种未核验理论。" },
    ]),
  },
  {
    slug: "tech-career",
    number: "06",
    title: "艺术",
    english: "ART & AESTHETICS",
    description:
      "从绘画、建筑、音乐到摄影与数字图像，理解艺术如何组织感知、空间、情感与公共记忆。",
    prompt: "当我们说一件作品“美”时，究竟在判断什么？",
    accent: "#a8c6b8",
    questions: artQuestions,
    candidates: candidateLibrary(artQuestions, [
      { title: "短视频正在改变我们的审美吗？", decision: "reserve", note: "原题现实关联强，但短期热点风险较高。" },
      { title: "电影为什么需要蒙太奇？", decision: "reserve", note: "影像叙事价值高，可作为电影专题入口。" },
      { title: "色彩如何影响人的情绪？", decision: "reserve", note: "需要区分生理效应与文化联想，避免统一结论。" },
      { title: "包豪斯如何改变日常用品？", decision: "reserve", note: "设计史线索清晰，适合物件与图版互动。" },
      { title: "书法中的留白为什么重要？", decision: "reserve", note: "可连接空间、节奏与东方美学专题。" },
      { title: "艺术品复制会削弱原作价值吗？", decision: "reserve", note: "与摄影、AI 艺术相邻，防止首轮概念拥挤。" },
      { title: "什么颜色最好看？", decision: "rejected", note: "主要依赖个人偏好，缺少稳定的共同讨论框架。" },
      { title: "蒙娜丽莎为什么出名？", decision: "rejected", note: "经典但已被反复讲述，单独作为探索入口新意有限。" },
    ]),
  },
];

export function getTopic(slug: string) {
  return topics.find((topic) => topic.slug === slug);
}

export function getTopicQuestionById(id?: string | null) {
  if (!id) return undefined;

  for (const topic of topics) {
    const question = topic.questions.find((item) => item.id === id);
    if (question) {
      return { topic, question };
    }
  }

  return undefined;
}

export function getTopicQuestionByTitle(title?: string | null) {
  if (!title) return undefined;

  for (const topic of topics) {
    const question = topic.questions.find((item) => item.title === title);
    if (question) {
      return { topic, question };
    }
  }

  return undefined;
}
