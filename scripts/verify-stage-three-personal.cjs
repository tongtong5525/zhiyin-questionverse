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

const { normalizePersonalState } = require(
  path.join(__dirname, "..", "lib", "personal-state.ts"),
);
const { buildActualTree } = require(
  path.join(__dirname, "..", "lib", "knowledge-tree-data.ts"),
);

const questionAId = "e677e735-7e54-4d1a-ad79-3240bdb4d5fe";
const questionBId = "00000000-0000-4000-8000-000000000001";
const questionATitle = "大学毕业后应该考研还是直接工作";
const questionBTitle = "AI 会取代教师吗";
const canonicalQuestion = {
  slug: "ai-teacher",
  title: "AI 会取代教师吗？",
  questionId: questionBId,
};
const visitedAt = "2026-11-21T12:00:00.000Z";
const visits = [
  {
    id: questionAId,
    questionId: questionAId,
    question: questionATitle,
    eyebrow: "A",
    href: `/overview?questionId=${questionAId}`,
    visitedAt,
  },
  {
    id: questionBId,
    questionId: questionBId,
    question: questionBTitle,
    eyebrow: "B",
    href: `/overview?questionId=${questionBId}`,
    visitedAt,
  },
];

const entries = [
  {
    key: "questionverse:saved:ai-teacher",
    value: "1",
  },
  {
    key: `questionverse:saved:id:${questionBId}`,
    value: "1",
  },
  {
    key: `questionverse:saved:q:${questionBTitle}`,
    value: "1",
  },
  {
    key: `questionverse:saved:id:${questionAId}`,
    value: "1",
  },
  {
    key: "questionverse:special:ai-teacher",
    value: "1",
  },
  {
    key: `questionverse:special:id:${questionBId}`,
    value: "1",
  },
  {
    key: `questionverse:special:id:${questionAId}`,
    value: "1",
  },
  {
    key: "questionverse:judgment:ai-teacher",
    value: "旧判断",
  },
  {
    key: `questionverse:judgment:id:${questionBId}`,
    value: "新判断",
  },
  {
    key: `questionverse:judgment:id:${questionAId}`,
    value: "A 判断",
  },
];

const normalized = normalizePersonalState({
  entries,
  visits,
  canonicalQuestion,
});

assert.equal(normalized.saved.length, 2, "旧/新 AI 收藏只能显示一份，并保留 A");
assert.equal(normalized.special.length, 2, "旧/新特别关注只能显示一份，并保留 A");
assert.equal(normalized.judgments.length, 2, "旧/新判断只能显示一份，并保留 A");
assert.equal(
  normalized.saved.filter((item) => item.questionId === questionBId).length,
  1,
);
assert.equal(
  normalized.special.filter((item) => item.questionId === questionBId).length,
  1,
);
assert.equal(
  normalized.judgments.find((item) => item.questionId === questionBId)?.text,
  "新判断",
  "存在 questionId 作用域记录时应优先使用新值",
);
assert.ok(
  normalized.saved.some((item) => item.questionId === questionAId),
  "A 作用域记录不能被 AI 旧键去重吞掉",
);

const disabledWins = normalizePersonalState({
  entries: [
    { key: "questionverse:saved:ai-teacher", value: "1" },
    { key: `questionverse:saved:id:${questionBId}`, value: "0" },
  ],
  visits,
  canonicalQuestion,
});
assert.equal(
  disabledWins.saved.length,
  0,
  "新作用域状态为取消时，旧键不能让它重新出现",
);

const tree = buildActualTree(visits, [`id:${questionBId}`]);
const completedTopics = tree.flatMap((domain) =>
  domain.topics.filter((topic) => topic.completed),
);
assert.equal(completedTopics.length, 1, "完成统计必须与完成节点一致");
assert.equal(completedTopics[0].id, questionBId);
assert.ok(
  !tree
    .flatMap((domain) => domain.topics)
    .find((topic) => topic.id === questionAId)?.completed,
  "B 的完成标记不能串到 A",
);

const qCompletedTree = buildActualTree(visits, [`q:${questionBTitle}`]);
assert.equal(
  qCompletedTree
    .flatMap((domain) => domain.topics)
    .filter((topic) => topic.completed).length,
  1,
  "旧 q 完成键只有在能映射到真实问题身份时才参与匹配",
);

const sameTitle = "三个同标题问题";
const sameTitleIds = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
  "44444444-4444-4444-8444-444444444444",
];
const ambiguityResults = [];

for (let count = 0; count <= 4; count += 1) {
  const ids = sameTitleIds.slice(0, count);
  const sameTitleVisits = ids.map((id) => ({
    id,
    questionId: id,
    question: sameTitle,
    eyebrow: sameTitle,
    href: `/overview?questionId=${id}`,
    visitedAt,
  }));
  const sameTitleEntries = [
    { key: `questionverse:saved:q:${sameTitle}`, value: "1" },
    { key: `questionverse:special:q:${sameTitle}`, value: "1" },
    { key: `questionverse:judgment:q:${sameTitle}`, value: "旧判断" },
  ];
  const result = normalizePersonalState({
    entries: sameTitleEntries,
    visits: sameTitleVisits,
    canonicalQuestion,
  });
  const expectedId = count === 1 ? ids[0] : undefined;
  assert.equal(result.saved.length, 1);
  assert.equal(result.special.length, 1);
  assert.equal(result.judgments.length, 1);
  assert.equal(result.saved[0].questionId, expectedId);
  assert.equal(result.special[0].questionId, expectedId);
  assert.equal(result.judgments[0].questionId, expectedId);

  const sameTitleTree = buildActualTree(sameTitleVisits, [`q:${sameTitle}`]);
  const completed = sameTitleTree
    .flatMap((domain) => domain.topics)
    .filter((topic) => topic.completed);
  assert.equal(completed.length, count === 1 ? 1 : 0);
  assert.equal(completed[0]?.id, expectedId);
  ambiguityResults.push({
    count,
    mappedQuestionId: result.saved[0].questionId ?? null,
    completed: completed.length,
  });
}

const oneMixed = normalizePersonalState({
  entries: [
    { key: `questionverse:saved:q:${sameTitle}`, value: "1" },
    {
      key: `questionverse:saved:id:${sameTitleIds[0]}`,
      value: "1",
    },
    { key: `questionverse:special:q:${sameTitle}`, value: "1" },
    {
      key: `questionverse:special:id:${sameTitleIds[0]}`,
      value: "1",
    },
  ],
  visits: [
    {
      id: sameTitleIds[0],
      questionId: sameTitleIds[0],
      question: sameTitle,
      eyebrow: sameTitle,
      href: `/overview?questionId=${sameTitleIds[0]}`,
      visitedAt,
    },
  ],
  canonicalQuestion,
});
assert.equal(oneMixed.saved.length, 1, "唯一映射时旧 q 与新键必须合并");
assert.equal(oneMixed.special.length, 1);
assert.equal(oneMixed.saved[0].questionId, sameTitleIds[0]);

const ambiguousMixed = normalizePersonalState({
  entries: [
    { key: `questionverse:saved:q:${sameTitle}`, value: "1" },
    ...sameTitleIds.slice(0, 3).map((id) => ({
      key: `questionverse:saved:id:${id}`,
      value: "1",
    })),
    { key: `questionverse:special:q:${sameTitle}`, value: "1" },
    ...sameTitleIds.slice(0, 3).map((id) => ({
      key: `questionverse:special:id:${id}`,
      value: "1",
    })),
  ],
  visits: sameTitleIds.slice(0, 3).map((id) => ({
    id,
    questionId: id,
    question: sameTitle,
    eyebrow: sameTitle,
    href: `/overview?questionId=${id}`,
    visitedAt,
  })),
  canonicalQuestion,
});
assert.equal(
  ambiguousMixed.saved.length,
  4,
  "歧义旧 q 必须保留独立文本项，并与三个 ID 项各一份",
);
assert.equal(ambiguousMixed.special.length, 4);
assert.equal(
  ambiguousMixed.saved.find((item) => item.slug === `q:${sameTitle}`)
    ?.questionId,
  undefined,
  "第三、第四个候选出现后仍不能恢复绑定",
);
assert.equal(
  new Set(ambiguousMixed.saved.map((item) => item.identity)).size,
  4,
);

console.log(
  JSON.stringify({
    result: "stage-three personal state checks passed",
    saved: normalized.saved.length,
    special: normalized.special.length,
    judgments: normalized.judgments.length,
    completedTopicCount: completedTopics.length,
    aAndBRemainIsolated: true,
    disabledScopedStateSuppressesLegacy: true,
    ambiguityResults,
    uniqueMixedMappingMerges: true,
    ambiguousMixedKeepsUnmappedTextIdentity: true,
  }),
);
