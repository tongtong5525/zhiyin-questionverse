/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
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

const {
  normalizeQuestionText,
  questionStorageKey,
  questionIdentityKey,
} = require(path.join(__dirname, "..", "lib", "question-identity.ts"));
const {
  appendJourneyQuestion,
} = require(path.join(__dirname, "..", "lib", "journey-query.ts"));
const {
  classifyQuestionDomain,
} = require(path.join(__dirname, "..", "lib", "question-domain.ts"));
const {
  liveQuestionSlug,
} = require(path.join(__dirname, "..", "lib", "question-slug.ts"));
const {
  buildLiveJourneyModel,
} = require(path.join(__dirname, "..", "lib", "live-journey-model.ts"));

function node({
  id,
  index,
  title,
  excerpt,
  publishedAt = "2025.03.12",
}) {
  return {
    id,
    index,
    year: publishedAt.slice(0, 4),
    monthDay: publishedAt.slice(5),
    dateLabel: publishedAt,
    displayCode: `SOURCE ${index + 1}`,
    title,
    author: `作者${index + 1}`,
    authorBadge: index === 0 ? "公开身份未标注" : "",
    excerpt,
    url: `https://example.com/zhihu/${id}`,
    tone: "gold",
    contentType: "知乎回答",
    voteUpCount: 0,
    commentCount: 0,
  };
}

function timeline(nodes) {
  return {
    nodes,
    archiveNodes: nodes,
    rangeStart: nodes[0].dateLabel,
    rangeEnd: nodes[nodes.length - 1].dateLabel,
    source: "live",
    retrievedAt: "2026-11-21T00:00:00.000Z",
  };
}

assert.equal(
  normalizeQuestionText("  ＡＩ　会取代教师吗？？ "),
  "AI 会取代教师吗",
);
assert.equal(
  questionIdentityKey("AI 会取代教师吗?"),
  questionIdentityKey("ＡＩ 会取代教师吗？"),
);
assert.equal(
  liveQuestionSlug("AI 会取代教师吗？"),
  liveQuestionSlug("ＡＩ 会取代教师吗"),
  "问号、空白与全半角差异不得生成不同 live slug",
);
assert.equal(
  appendJourneyQuestion(
    "/explore",
    "  ＡＩ　会取代教师吗？？ ",
    "864F221C-EC9D-4484-82CA-81065E993AB2",
  ),
  "/explore?q=AI+%E4%BC%9A%E5%8F%96%E4%BB%A3%E6%95%99%E5%B8%88%E5%90%97&questionId=864f221c-ec9d-4484-82ca-81065e993ab2",
);
assert.equal(
  questionStorageKey(
    "questionverse:favorites",
    "AI 会取代教师吗?",
  ),
  questionStorageKey(
    "questionverse:favorites",
    "ＡＩ 会取代教师吗？？",
  ),
);
assert.equal(
  classifyQuestionDomain("AI 论文图片是否构成学术不端？"),
  "academic-ai",
);
assert.equal(
  classifyQuestionDomain("短视频正在改变我们的审美吗？"),
  "general",
);

const crossDomainNode = node({
  id: "cross-domain",
  index: 0,
  title: "AI 论文图片与癌症患者",
  excerpt:
    "因为 AI 生成图片引发论文质疑，文中也提到癌症患者的治疗经历与技术工具。",
});
const crossDomainModel = buildLiveJourneyModel({
  timeline: timeline([crossDomainNode]),
  question: "短视频正在改变我们的审美吗？",
});

assert.equal(crossDomainModel.history.coverage.domainLabel, "通用问题");
assert.ok(
  crossDomainModel.factors.every(
    (factor) => factor.category !== "technology",
  ),
  "非技术问题不得因来源出现“技术”二字新增技术因素",
);
assert.ok(
  crossDomainModel.viewpoints.every(
    (viewpoint) => viewpoint.stance === "uncertain",
  ),
  "系统不得只凭关键词推断作者立场",
);
assert.ok(
  crossDomainModel.history.gaps.every(
    (gap) =>
      !gap.id.startsWith("cancer-") &&
      !gap.id.startsWith("ai-paper"),
  ),
  "通用问题不得套用癌症或学术 AI 的固定留白",
);
assert.ok(
  crossDomainModel.viewpoints.every(
    (viewpoint) => !["癌症", "学术"].some((term) => viewpoint.title.includes(term)),
  ),
  "通用问题的观点主题不得被来源中的跨领域关键词劫持",
);

const causalModel = buildLiveJourneyModel({
  timeline: timeline([crossDomainNode]),
  question: "AI 会改变内容创作流程吗？",
});
assert.ok(
  causalModel.factors.every(
    (factor) =>
      factor.evidenceStatus !== "independent-support" &&
      !factor.statusLabel.includes("已核实"),
  ),
  "单个回答中的因果词不能升级为独立核实",
);
assert.ok(
  causalModel.factors.some(
    (factor) => factor.evidenceStatus === "source-explanation",
  ),
  "来源提出的因果解释应保留为待独立核验的来源解释",
);

const repeatedNodes = [
  node({
    id: "repeat-1",
    index: 0,
    title: "短视频平台与审美分发",
    excerpt: "短视频平台规则和内容分发会影响审美反馈。",
    publishedAt: "2024.01.02",
  }),
  node({
    id: "repeat-2",
    index: 1,
    title: "短视频审美与平台机制",
    excerpt: "短视频分发机制会让同一审美内容的可见度不同。",
    publishedAt: "2025.01.02",
  }),
];
const repeatedModel = buildLiveJourneyModel({
  timeline: timeline(repeatedNodes),
  question: "短视频正在改变我们的审美吗？",
});
const repeatedFactor = repeatedModel.factors.find(
  (factor) => factor.evidenceIds.length >= 2,
);
assert.ok(repeatedFactor, "测试样例应形成多来源共同提及");
assert.equal(repeatedFactor.evidenceStatus, "multi-source-mention");
assert.equal(repeatedFactor.statusLabel, "多来源提及 · 不等于已核实");

const catModel = buildLiveJourneyModel({
  timeline: timeline([
    node({
      id: "cat-counterexample",
      index: 0,
      title: "平台与机构的综合材料",
      excerpt:
        "平台规则和市场竞争可能让机构调整家庭责任，这也与论文数据有关，AI 技术用于检测。",
      publishedAt: "2025.05.08",
    }),
  ]),
  question: "猫为什么喜欢纸箱？",
});
assert.deepEqual(
  catModel.factors,
  [],
  "来源没有与当前问题语义相关的表达时，不得生成直接或专业因素",
);
console.log(`猫纸箱反例因素数=${catModel.factors.length}`);

const negatedA = buildLiveJourneyModel({
  timeline: timeline([
    node({
      id: "postgrad-negated-source",
      index: 0,
      title: "考研与就业材料",
      excerpt:
        "机构、市场、责任和论文数据被同时提到。材料本科并不是找不到技术工作。",
      publishedAt: "2025.06.01",
    }),
  ]),
  question: "大学毕业后应该考研还是直接工作？",
});
assert.deepEqual(
  negatedA.factors.map((factor) => factor.category),
  ["direct"],
  "否定或让步句中的“技术工作”以及无关系词共现不得生成专业因素",
);

const positiveTech = buildLiveJourneyModel({
  timeline: timeline([
    node({
      id: "postgrad-positive-tech-source",
      index: 0,
      title: "AI 与大学毕业生求职",
      excerpt:
        "AI 技术提高了招聘筛选效率，因此改变了大学毕业生的求职流程。",
      publishedAt: "2025.06.02",
    }),
  ]),
  question: "大学毕业后应该考研还是直接工作？",
});
assert.ok(
  positiveTech.factors.some(
    (factor) => factor.category === "technology",
  ),
  "真实相关的 AI 技术因果表达仍应生成技术因素",
);
console.log(
  `否定技术因素类别=${negatedA.factors.map((factor) => factor.category).join(",")}`,
);
console.log(
  `正例技术因素=${positiveTech.factors.some((factor) => factor.category === "technology")}`,
);

const semanticCategories = buildLiveJourneyModel({
  timeline: timeline([
    node({
      id: "semantic-category-source",
      index: 0,
      title: "AI 内容治理中的多维条件",
      excerpt:
        "平台规则会限制内容分发。市场竞争会加剧流量压力。机构需要承担审核责任。论文数据表明检测结果存在偏差。",
      publishedAt: "2025.06.03",
    }),
  ]),
  question:
    "为什么平台规则、市场竞争、机构责任和论文数据都会影响 AI 内容治理？",
});
const semanticCategorySet = new Set(
  semanticCategories.factors.map((factor) => factor.category),
);
for (const category of [
  "institution",
  "environment",
  "responsibility",
  "evidence",
]) {
  assert.ok(
    semanticCategorySet.has(category),
    `真实相关的 ${category} 表达不应被过度门控`,
  );
}

const timelineSource = fs.readFileSync(
  path.join(__dirname, "..", "app", "timeline", "page.tsx"),
  "utf8",
);
assert.ok(
  !timelineSource.includes('eq("slug", "ai-teacher")'),
  "时间线不得固定查询 AI 教师问题",
);

const stage06Source = fs.readFileSync(
  path.join(
    __dirname,
    "..",
    "public",
    "trea",
    "journey-stage-runtime",
    "js",
    "stage06.js",
  ),
  "utf8",
);
for (const legacyText of [
  "替代速度之争",
  "Frey & Osborne",
  "Autor",
  "2013 / 2017",
  "Journal of Economic Perspectives",
  "getViewpoint('vp1')",
  "getComparison('vp1', 'vp2')",
]) {
  assert.ok(
    !stage06Source.includes(legacyText),
    `重新认识不得保留旧主题硬编码：${legacyText}`,
  );
}
assert.ok(stage06Source.includes("store.collisionPair()"));
assert.ok(stage06Source.includes("selectedComparison"));

const museumSource = fs.readFileSync(
  path.join(__dirname, "..", "app", "components", "museum-home.tsx"),
  "utf8",
);
assert.ok(!museumSource.includes("explore-dashboard"));
assert.ok(!museumSource.includes("04 / 成团探索"));
assert.ok(!museumSource.includes('href="/question/postgrad-or-job"'));
assert.ok(!museumSource.includes('href="/timeline"'));

assert.equal(
  fs.existsSync(
    path.join(
      __dirname,
      "..",
      "public",
      "trea",
      "journey-stage-runtime",
      "data",
      "base-topic.js",
    ),
  ),
  false,
  "旧 base-topic.js 不应继续留在正式运行体",
);

const databaseCheckSource = fs.readFileSync(
  path.join(__dirname, "verify-p0-db.cjs"),
  "utf8",
);
assert.ok(!databaseCheckSource.includes("findOrCreateQuestion"));

console.log("P0 model checks passed");
