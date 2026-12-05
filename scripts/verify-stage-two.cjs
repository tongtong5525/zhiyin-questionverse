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
  journeyStages,
} = require(path.join(__dirname, "..", "lib", "journey-stages.ts"));
const {
  buildLiveJourneyModel,
} = require(path.join(__dirname, "..", "lib", "live-journey-model.ts"));
const {
  buildTreaJourneyTopic,
} = require(path.join(__dirname, "..", "lib", "trea-journey-topic.ts"));
const {
  buildTraeEpochPayload,
} = require(path.join(__dirname, "..", "lib", "trae-epoch-data.ts"));
const {
  isForbiddenTraeAliasPath,
  isRetiredEpochRuntimePath,
  normalizeTreaPath,
} = require(path.join(__dirname, "..", "lib", "trea-path-guard.ts"));

function source({
  id,
  title,
  excerpt,
  author,
  publishedAt,
  contentType = "知乎回答",
}) {
  return {
    id,
    index: Number(id.replace(/\D/g, "").slice(-2)) || 0,
    year: publishedAt.slice(0, 4),
    monthDay: publishedAt.slice(5),
    dateLabel: publishedAt,
    displayCode: `SOURCE ${id}`,
    title,
    author,
    excerpt,
    url: `https://www.zhihu.com/question/${id}/answer/${id}`,
    tone: "gold",
    authorBadge: "",
    contentType,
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
    retrievedAt: "2026-11-21T12:00:00.000Z",
  };
}

assert.equal(journeyStages.length, 6);
assert.deepEqual(
  journeyStages.map((stage) => stage.label),
  ["观点速览", "时光机", "时代回声", "成因探索", "观点碰撞", "重新认识"],
);
assert.equal(journeyStages[0].href, "/overview");

const aNodes = [
  source({
    id: "a01",
    title: "本科毕业应该考研还是找工作",
    excerpt:
      "目标是进入有学历门槛的岗位，读研能提供资格；但学费、生活费和晚三年收入都是机会成本。",
    author: "甲",
    publishedAt: "2024.02.01",
  }),
  source({
    id: "a02",
    title: "毕业后直接工作还是读研",
    excerpt:
      "就业市场更看重真实项目和工作经验，先工作可以更早得到行业反馈，也要考虑岗位竞争。",
    author: "乙",
    publishedAt: "2025.03.02",
  }),
  source({
    id: "a03",
    title: "材料专业考研选择",
    excerpt:
      "个人目标、方向兴趣和家庭支持会改变选择，研究生学历不是所有人的必要条件。",
    author: "丙",
    publishedAt: "2026.04.03",
  }),
];

const bNodes = [
  source({
    id: "b01",
    title: "AI 会不会取代教师",
    excerpt:
      "AI不会取代老师。师生互动、课堂陪伴和育人关系仍然是教师职业的重要责任。",
    author: "丁",
    publishedAt: "2026.05.01",
  }),
  source({
    id: "b02",
    title: "AI 与知识教学",
    excerpt:
      "人工智能可以讲解知识和提供个性化辅导，但学生学习动机、提问和独立思考仍需教师引导。",
    author: "戊",
    publishedAt: "2026.06.02",
    contentType: "知乎文章",
  }),
  source({
    id: "b03",
    title: "教师角色的不可替代性",
    excerpt:
      "教师与现实世界的强交互性决定技术工具难以完全替代，学校制度与职业责任也构成边界。",
    author: "己",
    publishedAt: "2026.07.03",
  }),
];

const modelA = buildLiveJourneyModel({
  timeline: timeline(aNodes),
  question: "大学毕业后应该考研还是直接工作？",
});
const modelB = buildLiveJourneyModel({
  timeline: timeline(bNodes),
  question: "AI 会取代教师吗？",
});

assert.ok(
  modelA.viewpoints.every((viewpoint) => viewpoint.stance === "uncertain"),
  "观点速览不得关键词判作者立场",
);
assert.ok(
  modelA.viewpoints.every((viewpoint) =>
    /^https:\/\//.test(viewpoint.sourceUrl),
  ),
  "每条观点必须保留真实来源 URL",
);
assert.ok(
  modelA.viewpoints.some((viewpoint) =>
    viewpoint.tags.includes("学历与资格"),
  ),
);
assert.ok(
  modelA.viewpoints.some((viewpoint) =>
    viewpoint.tags.includes("就业与行业环境"),
  ),
);
assert.ok(
  modelA.viewpoints.some((viewpoint) =>
    viewpoint.tags.includes("经济与机会成本"),
  ),
);
assert.ok(
  modelB.viewpoints.some((viewpoint) =>
    viewpoint.tags.includes("师生互动与育人"),
  ),
);
assert.ok(
  modelB.viewpoints.some((viewpoint) =>
    viewpoint.tags.includes("知识传授与个性化"),
  ),
);
assert.ok(
  !new Set(modelB.viewpoints.map((viewpoint) => viewpoint.tags[0])).has(
    undefined,
  ),
);

for (const model of [modelA, modelB]) {
  assert.ok(
    model.factors.every(
      (factor) =>
        factor.evidenceStatus !== "independent-support" &&
        !factor.statusLabel.startsWith("独立支持"),
    ),
    "没有独立证据时不得把因素写成已核实",
  );
  const topic = buildTreaJourneyTopic(model);
  assert.equal(topic.stages.length, 6);
  assert.equal(topic.viewpoints.length, model.viewpoints.length);
  assert.equal(
    Object.keys(topic.comparisons).length,
    (model.viewpoints.length * (model.viewpoints.length - 1)) / 2,
    "任意两条当前来源观点都应有可比较载荷",
  );
  assert.ok(
    topic.viewpoints.every((viewpoint) =>
      ["知乎回答", "知乎文章"].includes(viewpoint.sourceType),
    ),
    "不能把真实来源统一写成公开文献",
  );
  assert.ok(
    topic.factors.every(
      (factor) =>
        factor.evidenceBasis.sourceClaim &&
        factor.evidenceBasis.systemSummary &&
        factor.evidenceBasis.independentEvidence,
    ),
    "成因必须区分来源观点、系统归纳和独立证据",
  );
  assert.ok(topic.revisit.verification.length > 0);
  assert.equal(topic.revisit.initialView, null);

  const epoch = buildTraeEpochPayload({
    timeline: model.timeline,
    question: model.question,
    sourceLabel: model.sourceLabel,
    selectedIndex: 0,
  });
  assert.ok(epoch.scene1.nodes.length > 0);
  assert.ok(
    epoch.scene1.nodes.every(
      (node) =>
        node.facts.some((fact) => fact.includes("来源发布时间")) &&
        node.url.startsWith("https://"),
    ),
    "时代回声节点必须说明来源发布时间并保留 URL",
  );
  assert.ok(
    epoch.scene2.voices.every(
      (voice) =>
        voice.meta.some(([label]) => label === "来源发布时间") &&
        voice.url.startsWith("https://"),
    ),
  );
}

const overviewPage = fs.readFileSync(
  path.join(__dirname, "..", "app", "overview", "page.tsx"),
  "utf8",
);
assert.ok(overviewPage.includes("ViewpointOverviewStage"));
assert.ok(
  overviewPage.includes("redirect("),
  "观点速览 q-only 兼容入口应在服务端补全 questionId",
);
assert.ok(
  !overviewPage.includes('"/question/postgrad-or-job/time-machine"'),
  "观点速览不得重新退化为时光机跳转",
);

const stage04 = fs.readFileSync(
  path.join(
    __dirname,
    "..",
    "public",
    "trea",
    "journey-stage-runtime",
    "js",
    "stage04.js",
  ),
  "utf8",
);
for (const label of ["来源观点", "系统归纳", "独立证据"]) {
  assert.ok(stage04.includes(label));
}
assert.ok(stage04.includes("来源发布时间"));
assert.ok(stage04.includes("factors.length"));
assert.ok(stage04.includes("factorEmpty"));
const stage04Html = fs.readFileSync(
  path.join(
    __dirname,
    "..",
    "public",
    "trea",
    "journey-stage-runtime",
    "04-origin.html",
  ),
  "utf8",
);
assert.ok(!stage04Html.includes("成因节点 · <span id=\"nodeCount\">05"));

const stage05 = fs.readFileSync(
  path.join(
    __dirname,
    "..",
    "public",
    "trea",
    "journey-stage-runtime",
    "js",
    "stage05.js",
  ),
  "utf8",
);
assert.ok(stage05.includes("topic.viewpoints.forEach"));
assert.ok(stage05.includes("store.setCollisionPair"));
assert.ok(stage05.includes("sourceType"));
assert.ok(!stage05.includes("topic.viewpoints.slice(0, 3)"));

const stage06 = fs.readFileSync(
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
assert.ok(stage06.includes("store.collisionPair()"));
assert.ok(stage06.includes("zhiyin-initial-view"));
assert.ok(stage06.includes("需要继续核验"));
assert.ok(stage06.includes("comparisonDims.common"));
assert.ok(stage06.includes("comparisonDims.divide"));
assert.ok(stage06.includes("comparisonDims.evidence"));
assert.ok(stage06.includes("comparisonDims.limits"));
assert.ok(!stage06.includes("Frey & Osborne"));
assert.ok(!stage06.includes("getViewpoint('vp1')"));

for (const scene of [
  "scene-1-time-v2.html",
  "scene-2-voices-v2.html",
  "scene-3-archive-v2.html",
]) {
  const html = fs.readFileSync(
    path.join(__dirname, "..", "public", "trea", "epoch-echo", scene),
    "utf8",
  );
  assert.ok(!html.includes(": SAMPLE_DATA"));
  assert.ok(!html.includes(": SAMPLE_ITEMS"));
  assert.ok(html.includes(": []"));
  assert.ok(html.includes("epoch-safe.js"));
  assert.ok(!html.includes("完整列表视图"));
  assert.ok(!html.includes("mode=classic"));
  assert.ok(!html.includes("藏经洞"));
}
for (const retiredScene of [
  "scene-1-time.html",
  "scene-2-voices.html",
  "scene-3-archive.html",
  "scene-4-blank.html",
]) {
  assert.equal(
    fs.existsSync(
      path.join(
        __dirname,
        "..",
        "public",
        "trea",
        "epoch-echo",
        retiredScene,
      ),
    ),
    false,
    `旧非 v2 场景仍留在公开目录：${retiredScene}`,
  );
}
const timeScene = fs.readFileSync(
  path.join(
    __dirname,
    "..",
    "public",
    "trea",
    "epoch-echo",
    "scene-1-time-v2.html",
  ),
  "utf8",
);
assert.ok(!timeScene.includes("['Ⅰ','Ⅱ','Ⅲ'][k]"));
assert.ok(timeScene.includes("ZYSafe.label(k)"));
assert.ok(timeScene.includes("ZYSafe.list(d.facts)"));

const proxy = fs.readFileSync(path.join(__dirname, "..", "proxy.ts"), "utf8");
const runtimeRoute = fs.readFileSync(
  path.join(__dirname, "..", "app", "trea-runtime", "[...path]", "route.ts"),
  "utf8",
);
assert.ok(proxy.includes("/trea/:path*"));
assert.ok(proxy.includes("/trea-runtime/:path*"));
assert.ok(proxy.includes("isRetiredEpochRuntimePath"));
assert.ok(runtimeRoute.includes("isRetiredEpochRuntimePath"));

const retiredVariants = [
  "/trea/epoch-echo/scene-1-time.html",
  "/trea/epoch-echo/scene-2-voices.html",
  "/trea/epoch-echo/scene-3-archive.html",
  "/trea/epoch-echo/scene-4-blank.html",
  "/trea-runtime/epoch-echo/SCENE-1-TIME.HTML",
  "/trea/epoch-echo/%73cene-2-voices.html",
  "/trea-runtime/epoch-echo/scene%2D3-archive.html",
  "/trea/epoch-echo/%2573cene-4-blank.html",
  "/trea/epoch-echo/guard/%2e%2e/scene-1-time.html",
  "/trea-runtime/epoch-echo/guard%5C..%5Cscene-2-voices.html",
];
for (const variant of retiredVariants) {
  assert.ok(
    isRetiredEpochRuntimePath(variant),
    `旧入口绕过未被守卫识别：${variant}`,
  );
}
for (const variant of [
  "/trae/epoch-echo/scene-1-time.html",
  "/trae/epoch-echo/scene-2-voices.html",
  "/trae/epoch-echo/scene-3-archive.html",
  "/trae/epoch-echo/scene-4-blank.html",
  "/trae/epoch-echo/%73cene-1-time.html",
  "/trae/epoch-echo/scene%2D2-voices.html",
  "/trae/epoch-echo/%2573cene-3-archive.html",
  "/trae/epoch-echo/SCENE-4-BLANK.HTML?probe=1",
  "/trae/epoch-echo/guard/%2e%2e/scene-1-time.html",
  "/trae/epoch-echo/guard%5C..%5Cscene-2-voices.html",
]) {
  assert.equal(
    isForbiddenTraeAliasPath(variant),
    true,
    `错误 /trae 前缀未被 fail-closed：${variant}`,
  );
}
assert.equal(
  isForbiddenTraeAliasPath("/trea/epoch-echo/scene-1-time-v2.html"),
  false,
  "正式 /trea 路径被错误地当成 /trae 错误别名",
);
for (const allowed of [
  "/trea/epoch-echo/scene-1-time-v2.html",
  "/trea/epoch-echo/scene-2-voices-v2.html",
  "/trea/epoch-echo/scene-3-archive-v2.html",
  "/trea/epoch-echo/scene-4-blank-v2.html",
  "/trea/epoch-echo/assets/core.js",
  "/trea-runtime/epoch-echo/assets/theme.css",
]) {
  assert.equal(
    isRetiredEpochRuntimePath(allowed),
    false,
    `正式 v2 或合法资源被误伤：${allowed}`,
  );
}
assert.equal(
  normalizeTreaPath(
    "/TREA/epoch-echo/guard/%252e%252e/SCENE%252D1%252DTIME.HTML",
  ),
  "/trea/epoch-echo/scene-1-time.html",
);

const timeMachine = fs.readFileSync(
  path.join(
    __dirname,
    "..",
    "public",
    "trea",
    "time-machine-runtime",
    "js",
    "zhiyin-bridge.js",
  ),
  "utf8",
);
assert.ok(timeMachine.includes("/api/search"));
assert.ok(timeMachine.includes("来源发布时间"));
assert.ok(timeMachine.includes("sourceCoordinateList"));
assert.ok(timeMachine.includes("--source-glow"));

console.log(
  JSON.stringify({
    result: "Stage 2 deterministic checks passed",
    stages: journeyStages.map((stage) => stage.label),
    viewpoints: {
      A: buildTreaJourneyTopic(modelA).viewpoints.length,
      B: buildTreaJourneyTopic(modelB).viewpoints.length,
    },
    sourceTypes: {
      A: [
        ...new Set(
          buildTreaJourneyTopic(modelA).viewpoints.map(
            (viewpoint) => viewpoint.sourceType,
          ),
        ),
      ],
      B: [
        ...new Set(
          buildTreaJourneyTopic(modelB).viewpoints.map(
            (viewpoint) => viewpoint.sourceType,
          ),
        ),
      ],
    },
  }),
);
