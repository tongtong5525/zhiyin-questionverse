/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

require.extensions[".ts"] = function loadTypeScript(module, filename) {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: filename,
  });
  module._compile(output.outputText, filename);
};

const originalLoad = Module._load;
Module._load = function loadWithoutServerOnly(request, parent, isMain) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, parent, isMain);
};

function makeItem({
  id,
  title,
  excerpt,
  contentType,
  rawType,
  knowledgeCategory,
  index,
}) {
  const url =
    rawType === "Question"
      ? `https://www.zhihu.com/question/${id}`
      : `https://zhuanlan.zhihu.com/p/${id}`;
  return {
    id,
    title,
    author: `作者${index}`,
    authorBadge: "",
    authorSignature: null,
    contentType,
    excerpt,
    excerptBasis: "ContentText",
    url,
    publishedAt: "2026/11/25",
    timeBasis: "CreateTime",
    createTime: 1_764_000_000 + index * 86_400,
    editTime: 1_764_000_000 + index * 86_400,
    authorityLevel: String(1 + (index % 4)),
    rankingScore: 1 + (index % 13) * 0.2,
    voteUpCount: index % 6 === 0 ? 0 : index * 7,
    commentCount: index % 5 === 0 ? 0 : index % 9,
    knowledgeCategory: {
      value: knowledgeCategory,
      label: {
        direct: "直接匹配",
        extension: "知识延伸",
        application: "实际应用",
        case: "案例探索",
      }[knowledgeCategory],
      confidence: 0.8 + (index % 4) * 0.05,
      evidence: ["第五阶段全组合筛选夹具"],
      reason: "用于验证知识主分类与其他筛选条件的精确交集。",
    },
    raw: {
      Title: title,
      Headline: null,
      ContentType: rawType,
      ContentID: id,
      ContentText: excerpt,
      Url: url,
      VoteUpCount: index % 6 === 0 ? 0 : index * 7,
      CommentCount: index % 5 === 0 ? 0 : index % 9,
      AuthorName: `作者${index}`,
      AuthorSignature: null,
      AuthorAvatar: null,
      AuthorBadge: null,
      AuthorBadgeText: null,
      EditTime: 1_764_000_000 + index * 86_400,
      CreateTime: 1_764_000_000 + index * 86_400,
      AuthorityLevel: String(1 + (index % 4)),
      RankingScore: 1 + (index % 13) * 0.2,
      CommentInfoList: [],
    },
  };
}

function signature(rows) {
  return rows.map((row) => row.item.id).join("|");
}

async function main() {
  const search = await import("../lib/search-ranking.ts");
  const domains = [
    ["机器学习神经网络", "编程算法与计算机模型。", "technology"],
    ["在线教育课堂", "教师、学生与课程。", "education"],
    ["博物馆文化", "历史与民俗研究。", "culture"],
    ["城市治理政策", "社会问题与公共制度。", "society"],
    ["生活习惯健康", "家庭饮食与睡眠。", "life"],
    ["视觉艺术摄影", "绘画与审美。", "art"],
  ];
  const depths = [
    ["零基础入门", "新手从基础概念开始。", "beginner"],
    ["系统学习路线", "实践案例、方法步骤与教程。", "intermediate"],
    ["专业推导", "包含公式、定理证明、实验与论文。", "advanced"],
  ];
  const contentTypes = [
    ["知乎回答", "Answer"],
    ["知乎文章", "Article"],
    ["知乎问题", "Question"],
  ];
  const categories = ["direct", "extension", "application", "case"];
  const items = [];
  let index = 0;

  for (const domain of domains) {
    for (const depth of depths) {
      for (const content of contentTypes) {
        const category = categories[index % categories.length];
        items.push(
          makeItem({
            id: `phase-five-${index}`,
            title: `${domain[0]} · ${depth[0]}`,
            excerpt: `${domain[1]} ${depth[1]}`,
            contentType: content[0],
            rawType: content[1],
            knowledgeCategory: category,
            index,
          }),
        );
        index += 1;
      }
    }
  }

  items.push(
    makeItem({
      id: "phase-five-unknown-fields",
      title: "机器学习字段未知",
      excerpt: "神经网络与算法。",
      contentType: "知乎回答",
      rawType: "Answer",
      knowledgeCategory: "direct",
      index,
    }),
    makeItem({
      id: "phase-five-uncategorized",
      title: "",
      excerpt: "",
      contentType: "内容类型未知",
      rawType: "Unknown",
      knowledgeCategory: "extension",
      index: index + 1,
    }),
  );

  const analyzed = search.analyzeSearchItems(
    items,
    "2026-11-25T10:00:00.000Z",
  );
  assert.equal(analyzed.length, items.length);
  assert.ok(
    categories.every((category) =>
      analyzed.some((row) => row.knowledgeCategory === category),
    ),
    "四主分类夹具都必须存在",
  );

  const aiOption = search.CONTENT_TYPE_OPTIONS.find(
    (option) => option.value === "ai-interpretation",
  );
  assert.ok(aiOption);
  assert.equal("disabled" in aiOption ? aiOption.disabled : false, false);
  assert.match(aiOption.note, /独立区域/);
  assert.match(aiOption.note, /不计入来源/);
  assert.equal(
    search.buildSearchResults(
      items,
      {
        ...search.DEFAULT_SEARCH_FILTERS,
        contentType: "ai-interpretation",
      },
      "2026-11-25T10:00:00.000Z",
    ).filtered.length,
    0,
    "AI 不属于知乎来源结果集",
  );

  const realContentTypes = search.CONTENT_TYPE_OPTIONS.filter(
    (option) => option.value !== "ai-interpretation",
  );
  const knowledgeCategories = ["all", ...categories];
  const resultSignatures = new Set();
  let combinations = 0;
  let nonEmpty = 0;

  for (const contentType of realContentTypes) {
    for (const domain of search.DOMAIN_OPTIONS) {
      for (const depth of search.DEPTH_OPTIONS) {
        for (const sort of search.SORT_OPTIONS || search.SEARCH_SORT_OPTIONS) {
          for (const knowledgeCategory of knowledgeCategories) {
            combinations += 1;
            const filters = {
              contentType: contentType.value,
              domain: domain.value,
              depth: depth.value,
              sort: sort.value,
              knowledgeCategory,
            };
            const result = search.buildSearchResults(
              items,
              filters,
              "2026-11-25T10:00:00.000Z",
            );
            const expectedCount = analyzed.filter(
              (row) =>
                (contentType.value === "all" ||
                  row.contentKind === contentType.value) &&
                (domain.value === "all" ||
                  row.domain.value === domain.value) &&
                (depth.value === "all" ||
                  row.depth.value === depth.value) &&
                (knowledgeCategory === "all" ||
                  row.knowledgeCategory === knowledgeCategory),
            ).length;
            assert.equal(
              result.filtered.length,
              expectedCount,
              JSON.stringify(filters),
            );
            assert.equal(
              new Set(result.filtered.map((row) => row.item.id)).size,
              result.filtered.length,
            );
            for (const row of result.filtered) {
              if (contentType.value !== "all") {
                assert.equal(row.contentKind, contentType.value);
              }
              if (domain.value !== "all") {
                assert.equal(row.domain.value, domain.value);
              }
              if (depth.value !== "all") {
                assert.equal(row.depth.value, depth.value);
              }
              if (knowledgeCategory !== "all") {
                assert.equal(row.knowledgeCategory, knowledgeCategory);
              }
            }
            if (result.filtered.length > 0) nonEmpty += 1;
            resultSignatures.add(signature(result.filtered));
          }
        }
      }
    }
  }

  assert.equal(combinations, 3200);
  assert.ok(nonEmpty > 0);
  assert.ok(resultSignatures.size > 100);

  const relevance = require(
    path.join(process.cwd(), "lib", "discovery-relevance.ts"),
  );
  const evidenceFile = path.join(
    process.cwd(),
    "shots",
    "phase-five-live-evidence.json",
  );
  assert.ok(fs.existsSync(evidenceFile), "真实五词证据文件不存在");
  const liveEvidence = JSON.parse(fs.readFileSync(evidenceFile, "utf8"));
  const relevanceChecks = [];
  for (const entry of liveEvidence.cases) {
    if (!entry.recommendation?.ok) continue;
    const result = relevance.filterRecommendationRelevance(
      entry.query,
      entry.recommendation.items,
    );
    assert.equal(result.conceptual, true);
    assert.equal(result.upstreamCount, entry.recommendation.items.length);
    assert.equal(
      result.items.length + result.filteredCount,
      result.upstreamCount,
    );
    for (const item of result.items) {
      const title = item.Title.normalize("NFKC").toLocaleLowerCase("zh-CN");
      assert.ok(result.terms.some((term) => title.includes(term)));
    }
    relevanceChecks.push({
      query: entry.query,
      upstreamCount: result.upstreamCount,
      relevantCount: result.items.length,
      filteredCount: result.filteredCount,
    });
  }
  const associationRule = relevanceChecks.find(
    (entry) => entry.query === "关联规则",
  );
  assert.ok(associationRule);
  assert.equal(associationRule.relevantCount, 0);
  assert.equal(associationRule.filteredCount, 5);
  assert.ok(
    relevanceChecks.find((entry) => entry.query === "机器学习").relevantCount >
      0,
  );

  console.log(
    JSON.stringify(
      {
        result: "phase five all-combination search checks passed",
        fixtureItems: items.length,
        combinations,
        nonEmptyCombinations: nonEmpty,
        distinctResultSets: resultSignatures.size,
        aiSourceResults: 0,
        aiFilterEnabled: true,
        recommendationRelevance: relevanceChecks,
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
