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
Module._load = function loadWithServerOnly(request, parent, isMain) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, parent, isMain);
};

const { topics } = require(path.join(
  __dirname,
  "..",
  "lib",
  "topic-catalog.ts",
));

const expectedThemes = [
  ["science-world", "科技"],
  ["education-growth", "教育"],
  ["culture-entertainment", "文化"],
  ["society-relationship", "社会"],
  ["life-consumption", "生活"],
  ["tech-career", "艺术"],
];

assert.equal(topics.length, 6, "必须保留六个主题入口");
assert.deepEqual(
  topics.map((topic) => [topic.slug, topic.title]),
  expectedThemes,
  "主题名称或既有路由发生意外变化",
);

const allTitles = new Set();
const allIds = new Set();
const allHrefs = new Set();
let totalCandidates = 0;
let totalQuestions = 0;

for (const topic of topics) {
  assert.equal(topic.candidates.length, 20, `${topic.title}应保留20个候选题`);
  assert.ok(
    topic.questions.length >= 10 && topic.questions.length <= 15,
    `${topic.title}正式话题必须为10–15个`,
  );
  totalCandidates += topic.candidates.length;
  totalQuestions += topic.questions.length;

  const selectedCandidates = topic.candidates.filter(
    (candidate) => candidate.decision === "selected",
  );
  assert.equal(
    selectedCandidates.length,
    topic.questions.length,
    `${topic.title}候选题入选状态与正式题单不一致`,
  );
  assert.deepEqual(
    selectedCandidates.map((candidate) => candidate.title),
    topic.questions.map((item) => item.title),
    `${topic.title}正式题单不是候选库中已入选题目的原样映射`,
  );

  for (const item of topic.questions) {
    assert.ok(item.id.trim(), `${topic.title}存在缺少 id 的话题`);
    assert.ok(item.title.trim(), `${item.id}缺少标题`);
    assert.ok(item.description.trim().length >= 20, `${item.title}简介过短`);
    assert.ok(item.category.trim(), `${item.title}缺少子分类`);
    assert.ok(item.kind.trim(), `${item.title}缺少话题类型`);
    assert.equal(item.tags.length, 3, `${item.title}必须包含3个标签`);
    assert.equal(
      item.explorationAngles.length,
      3,
      `${item.title}必须包含3个探索角度`,
    );
    assert.ok(item.href.startsWith("/"), `${item.title}链接不是站内路径`);
    assert.ok(!allTitles.has(item.title), `话题标题重复：${item.title}`);
    assert.ok(!allIds.has(item.id), `话题 id 重复：${item.id}`);
    assert.ok(!allHrefs.has(item.href), `话题链接重复：${item.href}`);
    allTitles.add(item.title);
    allIds.add(item.id);
    allHrefs.add(item.href);

    const url = new URL(item.href, "https://catalog.invalid");
    assert.ok(url.searchParams.get("q"), `${item.title}链接缺少 q 参数`);
    if (!item.href.startsWith("/question/")) {
      assert.equal(
        url.searchParams.get("topic"),
        item.id,
        `${item.title}链接未携带对应 topic id`,
      );
    }
  }
}

assert.equal(totalCandidates, 120, "候选话题总数应为120");
assert.equal(totalQuestions, 72, "正式话题总数应为72");

console.log(
  JSON.stringify(
    {
      result: "Topic catalog checks passed",
      themes: topics.map((topic) => ({
        title: topic.title,
        candidates: topic.candidates.length,
        selected: topic.questions.length,
      })),
      totalCandidates,
      totalQuestions,
    },
    null,
    2,
  ),
);
