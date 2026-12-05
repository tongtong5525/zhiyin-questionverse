/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function makeItem({
  id,
  title,
  excerpt,
  contentType = "知乎文章",
  rawType = "Article",
  url = `https://zhuanlan.zhihu.com/p/${id}`,
}) {
  return {
    id,
    title,
    author: "测试作者",
    authorBadge: "",
    authorSignature: null,
    contentType,
    excerpt,
    excerptBasis: "ContentText",
    url,
    publishedAt: "时间未知",
    timeBasis: null,
    createTime: null,
    editTime: null,
    authorityLevel: null,
    rankingScore: null,
    voteUpCount: null,
    commentCount: null,
    raw: {
      Title: title,
      Headline: null,
      ContentType: rawType,
      ContentID: id,
      ContentText: excerpt,
      Url: url,
      VoteUpCount: null,
      CommentCount: null,
      AuthorName: "测试作者",
      AuthorSignature: null,
      AuthorAvatar: null,
      AuthorBadge: null,
      AuthorBadgeText: null,
      EditTime: null,
      CreateTime: null,
      AuthorityLevel: null,
      RankingScore: null,
      CommentInfoList: null,
    },
  };
}

function success(query, items, cached = false) {
  return {
    ok: true,
    query,
    retrievedAt: "2026-11-25T08:00:00.000Z",
    items,
    meta: {
      count: items.length,
      searchHashId: `hash-${query}`,
      cached,
      provider: "zhihu",
    },
  };
}

async function main() {
  const knowledge = await import("../lib/search-knowledge.ts");

  const acceptanceTerms = [
    {
      query: "人工智能",
      canonical: "人工智能",
      requiredRelations: ["机器学习", "自然语言处理", "推荐系统"],
    },
    {
      query: "机器学习",
      canonical: "机器学习",
      requiredRelations: ["监督学习", "梯度下降", "推荐系统"],
    },
    {
      query: "关联规则",
      canonical: "关联规则",
      requiredRelations: [
        "Apriori",
        "FP-Growth",
        "支持度",
        "置信度",
        "提升度",
        "教育数据挖掘",
      ],
    },
    {
      query: "神经网络",
      canonical: "神经网络",
      requiredRelations: ["反向传播", "激活函数", "图像识别"],
    },
    {
      query: "教育技术",
      canonical: "教育技术",
      requiredRelations: ["教学设计", "学习分析", "在线学习", "智能导学系统"],
    },
  ];

  const profiles = acceptanceTerms.map((expected) => {
    const result = knowledge.understandSearchQuery(expected.query);
    assert.equal(result.matchedConcept?.canonical, expected.canonical);
    assert.equal(result.lowConfidence, false);
    assert.ok(result.expansionQuery);
    assert.ok(result.expansionQuery.length <= 100);
    assert.ok(result.selectedExpansionTerms.length >= 2);
    assert.ok(result.selectedExpansionTerms.length <= 3);
    for (const term of expected.requiredRelations) {
      assert.ok(
        result.relatedConcepts.some((concept) => concept.term === term),
        `${expected.query} 应包含专业知识关系：${term}`,
      );
    }
    assert.ok(
      result.relatedConcepts.every(
        (concept) =>
          concept.relation &&
          concept.relationLabel &&
          concept.confidence >= 0.84 &&
          concept.rationale.length > 8,
      ),
      `${expected.query} 的每条相关概念都必须有专业关系和说明`,
    );
    return {
      query: expected.query,
      canonical: result.matchedConcept.canonical,
      aliases: result.aliases.map((alias) => alias.term),
      intents: result.intents.map((intent) => intent.value),
      expansionQuery: result.expansionQuery,
      relations: result.relatedConcepts.map((concept) => ({
        term: concept.term,
        relation: concept.relation,
      })),
    };
  });

  const aliasQueries = [
    ["artificial intelligence", "人工智能"],
    ["machine learning", "机器学习"],
    ["association rules", "关联规则"],
    ["artificial neural network", "神经网络"],
    ["educational technology", "教育技术"],
  ];
  for (const [query, canonical] of aliasQueries) {
    assert.equal(
      knowledge.understandSearchQuery(query).matchedConcept?.canonical,
      canonical,
      `${query} 应归一化到 ${canonical}`,
    );
  }

  const intentCases = [
    ["什么是关联规则", "concept"],
    ["神经网络为什么能学习", "principle"],
    ["机器学习系统学习路线", "method"],
    ["关联规则在教育数据挖掘中的应用", "application"],
    ["机器学习和深度学习有什么区别", "comparison"],
    ["教育技术的真实应用案例", "case"],
  ];
  for (const [query, expectedIntent] of intentCases) {
    const result = knowledge.understandSearchQuery(query);
    assert.equal(
      result.intents[0]?.value,
      expectedIntent,
      `${query} 的首要意图应为 ${expectedIntent}`,
    );
    assert.ok(result.intents[0].confidence >= 0.45);
    assert.ok(result.intents[0].evidence.length > 0);
  }

  const naturalProfiles = [
    {
      concept: "人工智能",
      contrast: "专家系统",
      applicationContext: "医疗诊断",
    },
    {
      concept: "机器学习",
      contrast: "深度学习",
      applicationContext: "推荐系统",
    },
    {
      concept: "关联规则",
      contrast: "序列模式",
      applicationContext: "零售分析",
    },
    {
      concept: "神经网络",
      contrast: "Transformer",
      applicationContext: "图像识别",
    },
    {
      concept: "教育技术",
      contrast: "教育数据挖掘",
      applicationContext: "教学管理",
    },
  ];
  const naturalChecks = [];
  for (const profile of naturalProfiles) {
    const cases = [
      {
        query: `如何学习${profile.concept}`,
        intent: "method",
      },
      {
        query: `系统学习${profile.concept}`,
        intent: "method",
      },
      {
        query: `为什么${profile.concept}`,
        intent: "principle",
      },
      {
        query: `${profile.concept}在${profile.applicationContext}中的应用`,
        intent: "application",
      },
      {
        query: `${profile.concept}与${profile.contrast}区别`,
        intent: "comparison",
      },
      {
        query: `${profile.concept}真实案例`,
        intent: "case",
      },
    ];
    for (const expected of cases) {
      const result = knowledge.understandSearchQuery(expected.query);
      assert.equal(
        result.matchedConcept?.canonical,
        profile.concept,
        `${expected.query} 应召回 ${profile.concept}`,
      );
      assert.equal(result.lowConfidence, false);
      assert.equal(
        result.intents[0]?.value,
        expected.intent,
        `${expected.query} 的首要意图应为 ${expected.intent}`,
      );
      assert.ok(result.expansionQuery, `${expected.query} 应生成扩展`);
      naturalChecks.push({
        query: expected.query,
        concept: result.matchedConcept.canonical,
        intent: result.intents[0].value,
        expansionQuery: result.expansionQuery,
      });
    }
  }

  const multiIntent = knowledge.understandSearchQuery(
    "关联规则的应用案例和原理",
  );
  assert.ok(multiIntent.intents.length >= 3);
  assert.ok(multiIntent.intents.some((intent) => intent.value === "application"));
  assert.ok(multiIntent.intents.some((intent) => intent.value === "case"));
  assert.ok(multiIntent.intents.some((intent) => intent.value === "principle"));

  const lowConfidenceQueries = [
    "神经网络蛋糕",
    "关联规则形状",
    "苹果",
    "ML",
    "教育科技产品",
  ];
  for (const query of lowConfidenceQueries) {
    const result = knowledge.understandSearchQuery(query);
    assert.equal(result.lowConfidence, true, `${query} 应为低置信`);
    assert.equal(result.expansionQuery, null, `${query} 不应扩展`);
    assert.equal(result.primaryIntent, null, `${query} 不应强行归类意图`);
  }

  const principle = knowledge.understandSearchQuery(
    "神经网络为什么能工作，原理是什么",
  );
  const method = knowledge.understandSearchQuery(
    "神经网络怎么训练，有哪些教程",
  );
  const application = knowledge.understandSearchQuery(
    "神经网络在图像识别中的应用",
  );
  assert.notEqual(principle.expansionQuery, method.expansionQuery);
  assert.notEqual(principle.expansionQuery, application.expansionQuery);
  assert.ok(principle.expansionQuery.includes("原理"));
  assert.ok(method.expansionQuery.includes("教程"));
  assert.ok(application.expansionQuery.includes("应用"));

  const originalItems = [
    makeItem({
      id: "direct-1",
      title: "关联规则入门",
      excerpt: "原查询直接返回的内容。",
    }),
  ];
  const duplicate = structuredClone(originalItems[0]);
  const extensionItem = makeItem({
    id: "extension-1",
    title: "Apriori 与频繁项集",
    excerpt: "介绍关联规则挖掘中的候选集生成方法。",
  });
  const applicationItem = makeItem({
    id: "application-1",
    title: "购物篮分析",
    excerpt: "购物篮分析使用关联规则发现商品共同购买模式。",
  });
  const caseItem = makeItem({
    id: "case-1",
    title: "某零售企业关联规则应用案例复盘",
    excerpt:
      "企业使用交易记录构建规则，支持度阈值0.2、提升度1.8，商品组合转化率提升12%。",
  });

  const calls = [];
  const successProvider = {
    kind: "keyword",
    async search(query, options) {
      calls.push({ query, ...options });
      if (options.purpose === "original") {
        return success(query, originalItems);
      }
      return success(query, [
        duplicate,
        extensionItem,
        applicationItem,
        caseItem,
      ]);
    },
  };
  const understanding = knowledge.understandSearchQuery(
    "关联规则在教育数据挖掘中的应用案例",
  );
  const merged = knowledge.mergeKnowledgeSearchItems(
    originalItems,
    [duplicate, extensionItem, applicationItem, caseItem],
    understanding,
  );
  assert.equal(merged.items.length, 4);
  assert.equal(new Set(merged.items.map((item) => item.id)).size, 4);
  assert.deepEqual(merged.categories, {
    direct: 1,
    extension: 1,
    application: 1,
    case: 1,
  });
  assert.equal(
    merged.items.find((item) => item.id === "direct-1").retrievalOrigin,
    "original",
  );
  assert.equal(
    merged.items.filter((item) => item.id === "direct-1").length,
    1,
  );
  assert.ok(
    merged.items.every(
      (item) =>
        item.knowledgeCategory &&
        item.knowledgeCategory.evidence.length > 0 &&
        item.knowledgeCategory.reason.length > 5,
    ),
  );

  const mlUnderstanding = knowledge.understandSearchQuery("机器学习");
  const associationUnderstanding =
    knowledge.understandSearchQuery("关联规则");
  function classifySingle(title, excerpt, understanding = mlUnderstanding) {
    return knowledge.mergeKnowledgeSearchItems(
      [],
      [makeItem({ id: `gate-${title}`, title, excerpt })],
      understanding,
    ).items[0].knowledgeCategory;
  }

  const algorithmPurpose = classifySingle(
    "决策树用于分类和回归",
    "这里讨论模型可完成的算法任务和预测目标。",
  );
  assert.equal(algorithmPurpose.value, "extension");
  assert.match(algorithmPurpose.reason, /独立于知识关系|现实对象/);

  const tutorialPractice = classifySingle(
    "决策树：从数学原理到动手实践",
    "这是一篇系统教程，讲解信息熵、剪枝和代码实现。",
  );
  assert.equal(tutorialPractice.value, "extension");
  assert.match(tutorialPractice.reason, /教程|采用|现实对象/);

  const bookTitleOnly = classifySingle(
    "《机器学习实战》学习笔记：第三章 决策树",
    "整理信息增益、基尼指数和决策树构造步骤。",
  );
  assert.equal(bookTitleOnly.value, "extension");
  assert.match(bookTitleOnly.reason, /案例|对象|过程|结果/);

  const genericMatrixUse = classifySingle(
    "这个应用于矩阵运算",
    "介绍矩阵乘法、转置和特征值。",
  );
  assert.equal(genericMatrixUse.value, "extension");
  assert.match(genericMatrixUse.reason, /未命中当前专业概念关系/);

  const realBankCase = classifySingle(
    "某银行用决策树构建信用卡欺诈识别模型，并报告召回率",
    "项目使用历史交易训练模型，上线后召回率达到74%。",
  );
  assert.equal(realBankCase.value, "case");
  assert.match(realBankCase.reason, /双重门控通过/);
  assert.ok(
    realBankCase.evidence.some((entry) =>
      entry.includes("可核验对象/场景"),
    ),
  );
  assert.ok(
    realBankCase.evidence.some((entry) =>
      entry.includes("可核验结果"),
    ),
  );

  const negatedCaseRelation = classifySingle(
    "某银行没有关联规则应用案例",
    "团队训练模型但没有实际结果。",
    associationUnderstanding,
  );
  assert.equal(negatedCaseRelation.value, "extension");
  assert.ok(
    negatedCaseRelation.evidence.every(
      (entry) =>
        !entry.includes("案例关系：") &&
        !entry.includes("案例信号：") &&
        !entry.includes("关联规则应用案例"),
    ),
  );

  const notACase = classifySingle(
    "某银行并非关联规则应用案例",
    "团队尚未取得召回率。",
    associationUnderstanding,
  );
  assert.equal(notACase.value, "extension");
  assert.ok(
    notACase.evidence.every(
      (entry) =>
        !entry.includes("案例关系：") &&
        !entry.includes("案例信号：") &&
        !entry.includes("关联规则应用案例"),
    ),
  );

  const realRetailApplication = classifySingle(
    "零售企业采用关联规则分析购物篮数据",
    "用于商品组合优化和库存安排。",
    associationUnderstanding,
  );
  assert.equal(realRetailApplication.value, "application");
  assert.match(realRetailApplication.reason, /三重门控通过/);
  assert.ok(
    realRetailApplication.evidence.some((entry) =>
      entry.includes("现实对象/场景"),
    ),
  );

  const aiUnderstanding = knowledge.understandSearchQuery("人工智能");
  const nlpTextbook = classifySingle(
    "自然语言处理教材",
    "教材介绍自然语言处理采用神经网络进行文本分类，没有现实部署对象。",
    aiUnderstanding,
  );
  assert.equal(nlpTextbook.value, "extension");
  assert.match(nlpTextbook.reason, /现实场景|现实对象|应用关系不能/);
  assert.ok(
    nlpTextbook.evidence.every(
      (entry) => !entry.includes("使用/采用语境"),
    ),
  );

  const courseDataMining = classifySingle(
    "课程文档：教育数据挖掘简介",
    "课程文档介绍教育数据挖掘使用关联规则，教学内容没有具体组织或业务对象。",
    associationUnderstanding,
  );
  assert.equal(courseDataMining.value, "extension");
  assert.match(courseDataMining.reason, /现实场景|现实对象|应用关系不能/);

  const medicalSystemApplication = classifySingle(
    "某医疗系统部署机器学习辅助诊断",
    "系统已部署模型并用于辅助诊断。",
  );
  assert.equal(medicalSystemApplication.value, "application");
  assert.match(medicalSystemApplication.reason, /三重门控通过/);
  assert.ok(
    medicalSystemApplication.evidence.some((entry) =>
      entry.includes("医疗系统"),
    ),
  );

  const negatedDeployment = classifySingle(
    "某医院计划引入机器学习模型",
    "项目尚未上线，也不能用于辅助诊断。",
  );
  assert.equal(negatedDeployment.value, "extension");
  assert.match(negatedDeployment.reason, /否定语境/);
  assert.ok(
    negatedDeployment.evidence.every(
      (entry) => !entry.includes("使用/采用语境"),
    ),
  );

  const cachePath = path.join(
    process.cwd(),
    ".cache",
    "questionverse",
    "zhihu-search-cache.json",
  );
  const cache = JSON.parse(fs.readFileSync(cachePath, "utf8"));
  const cachedEntries = Object.values(cache.entries);
  const originalEntry = cachedEntries.find(
    (entry) => entry.value.query === "机器学习",
  );
  const expansionEntry = cachedEntries.find(
    (entry) =>
      entry.value.query === mlUnderstanding.expansionQuery,
  );
  assert.ok(originalEntry, "必须复用已有“机器学习”原查询缓存");
  assert.ok(expansionEntry, "必须复用已有“机器学习”扩展查询缓存");
  const realCacheMerge = knowledge.mergeKnowledgeSearchItems(
    originalEntry.value.items,
    expansionEntry.value.items,
    mlUnderstanding,
  );
  assert.equal(realCacheMerge.items.length, 20);
  assert.deepEqual(realCacheMerge.categories, {
    direct: 10,
    extension: 9,
    application: 0,
    case: 1,
  });
  const realCacheByTitle = Object.fromEntries(
    realCacheMerge.items.map((item) => [
      item.title,
      {
        category: item.knowledgeCategory.value,
        reason: item.knowledgeCategory.reason,
        evidence: item.knowledgeCategory.evidence,
      },
    ]),
  );
  assert.equal(
    realCacheByTitle[
      "策略产品经理必读系列—第六讲决策树模型基本概念及如何构建"
    ].category,
    "extension",
  );
  assert.equal(
    realCacheByTitle[
      "决策树完全详解:从信息熵到剪枝策略的数学之旅"
    ].category,
    "extension",
  );
  assert.equal(
    realCacheByTitle[
      "《机器学习实战》学习笔记:第三章 决策树"
    ].category,
    "extension",
  );
  assert.equal(
    realCacheByTitle[
      "PE、PB、动量…你按顺序筛选股票?其实你在用决策树!"
    ].category,
    "case",
  );

  const combined = await knowledge.searchKnowledgeWithProvider(
    "关联规则",
    successProvider,
  );
  assert.equal(calls.length, 2);
  assert.equal(calls[0].purpose, "original");
  assert.equal(calls[0].query, "关联规则");
  assert.equal(calls[1].purpose, "expansion");
  assert.equal(combined.meta.knowledge.expansion.callLimit, 2);
  assert.equal(combined.meta.knowledge.expansion.attemptedCalls, 2);
  assert.equal(combined.meta.knowledge.expansion.status, "completed");
  assert.equal(combined.items.length, 4);
  assert.equal(
    new Set(
      combined.items.map((item) =>
        item.raw.ContentID
          ? `content:${item.raw.ContentID}`
          : `url:${item.url}`,
      ),
    ).size,
    combined.items.length,
  );

  calls.length = 0;
  await knowledge.searchKnowledgeWithProvider("苹果", successProvider);
  assert.equal(calls.length, 1, "低置信词只能调用原查询");

  calls.length = 0;
  const failureProvider = {
    kind: "keyword",
    async search(query, options) {
      calls.push({ query, ...options });
      if (options.purpose === "original") {
        return success(query, originalItems);
      }
      const error = new Error("扩展检索超时");
      error.code = "TIMEOUT";
      throw error;
    },
  };
  const failedExpansion = await knowledge.searchKnowledgeWithProvider(
    "关联规则",
    failureProvider,
  );
  assert.equal(calls.length, 2);
  assert.equal(failedExpansion.items.length, 1);
  assert.equal(
    failedExpansion.meta.knowledge.expansion.status,
    "failed",
  );
  assert.equal(
    failedExpansion.meta.knowledge.expansion.errorCode,
    "TIMEOUT",
  );
  assert.match(
    failedExpansion.meta.knowledge.expansion.message,
    /原查询结果已完整保留/,
  );

  calls.length = 0;
  const emptyProvider = {
    kind: "keyword",
    async search(query, options) {
      calls.push({ query, ...options });
      if (options.purpose === "original") {
        return success(query, originalItems);
      }
      const error = new Error("没有扩展结果");
      error.code = "EMPTY_RESULTS";
      throw error;
    },
  };
  const emptyExpansion = await knowledge.searchKnowledgeWithProvider(
    "关联规则",
    emptyProvider,
  );
  assert.equal(calls.length, 2);
  assert.equal(
    emptyExpansion.meta.knowledge.expansion.status,
    "empty_results",
  );
  assert.equal(emptyExpansion.items.length, 1);

  console.log(
    JSON.stringify(
      {
        ok: true,
        acceptanceProfiles: profiles,
        aliasChecks: aliasQueries.length,
        intentChecks: intentCases,
        naturalQuestionChecks: naturalChecks,
        multiIntent: multiIntent.intents,
        lowConfidenceQueries,
        intentExpansionQueries: {
          principle: principle.expansionQuery,
          method: method.expansionQuery,
          application: application.expansionQuery,
        },
        categoryMerge: {
          categories: merged.categories,
          uniqueItems: merged.items.length,
          categoriesPerItem: merged.items.map((item) => ({
            id: item.id,
            category: item.knowledgeCategory.value,
            evidence: item.knowledgeCategory.evidence,
          })),
        },
        classificationGates: {
          algorithmPurpose,
          tutorialPractice,
          bookTitleOnly,
          genericMatrixUse,
          realBankCase,
          negatedCaseRelation,
          notACase,
          realRetailApplication,
          nlpTextbook,
          courseDataMining,
          medicalSystemApplication,
          negatedDeployment,
        },
        realCacheClassification: {
          counts: realCacheMerge.categories,
          items: Object.entries(realCacheByTitle).map(
            ([title, classification]) => ({
              title,
              ...classification,
            }),
          ),
        },
        providerContract: {
          successCalls: 2,
          lowConfidenceCalls: 1,
          failedExpansionPreservedOriginal: true,
          emptyExpansionPreservedOriginal: true,
        },
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
