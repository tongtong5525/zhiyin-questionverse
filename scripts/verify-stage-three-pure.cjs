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

const { parsePublishedDate } = require(
  path.join(__dirname, "..", "lib", "published-date.ts"),
);
const { buildSnapshotIdentity } = require(
  path.join(__dirname, "..", "lib", "snapshot-identity.ts"),
);

const dateCases = [
  {
    input: "2026/11/21",
    dateLabel: "2026.11.21",
    iso: "2026-11-20T16:00:00.000Z",
  },
  {
    input: "2026.11.21",
    dateLabel: "2026.11.21",
    iso: "2026-11-20T16:00:00.000Z",
  },
  {
    input: "2026-11-21",
    dateLabel: "2026.11.21",
    iso: "2026-11-20T16:00:00.000Z",
  },
  {
    input: "2026年11月21日 08:30",
    dateLabel: "2026.11.21",
    iso: "2026-11-21T00:30:00.000Z",
  },
  {
    input: "2026-11-20T23:30:00.000Z",
    dateLabel: "2026.11.21",
    iso: "2026-11-20T23:30:00.000Z",
  },
  {
    input: "2026-11-20T23:30:00+08:00",
    dateLabel: "2026.11.20",
    iso: "2026-11-20T15:30:00.000Z",
  },
];

for (const testCase of dateCases) {
  const parsed = parsePublishedDate(testCase.input);
  assert.ok(parsed, `${testCase.input} 应能解析`);
  assert.equal(parsed.dateLabel, testCase.dateLabel);
  assert.equal(parsed.iso, testCase.iso);
  assert.match(parsed.sortKey, /^\d{8}$/);
  assert.ok(Number.isFinite(Date.parse(parsed.iso)));
}

for (const invalid of [
  "",
  "时间未知",
  "2026-02-30",
  "2026-13-01",
  "2026-11-21 24:00",
  "2026-11-21T10:00:00+15:00",
  "not-a-date",
  null,
  undefined,
]) {
  assert.equal(
    parsePublishedDate(invalid),
    null,
    `${String(invalid)} 必须返回 null 而不是 NaN/undefined 值`,
  );
}

const items = [
  {
    id: "a",
    title: "来源 A",
    author: "作者 A",
    authorBadge: "",
    contentType: "知乎回答",
    excerpt: "摘要 A",
    url: "https://www.zhihu.com/question/1/answer/1",
    publishedAt: "2026/11/20",
    voteUpCount: 10,
    commentCount: 2,
  },
  {
    id: "b",
    title: "来源 B",
    author: "作者 B",
    authorBadge: "",
    contentType: "知乎文章",
    excerpt: "摘要 B",
    url: "https://zhuanlan.zhihu.com/p/2",
    publishedAt: "2026-11-21T08:00:00+08:00",
    voteUpCount: 8,
    commentCount: 1,
  },
];
const questionId = "e677e735-7e54-4d1a-ad79-3240bdb4d5fe";
const retrievedAt = "2026-11-21T12:00:00.000Z";
const first = buildSnapshotIdentity({
  questionId,
  retrievedAt,
  items,
});
const reordered = buildSnapshotIdentity({
  questionId,
  retrievedAt,
  items: [...items].reverse(),
});
const later = buildSnapshotIdentity({
  questionId,
  retrievedAt: "2026-11-21T12:01:00.000Z",
  items,
});
const changed = buildSnapshotIdentity({
  questionId,
  retrievedAt,
  items: items.map((item, index) =>
    index === 0 ? { ...item, url: `${item.url}-changed` } : item,
  ),
});

assert.deepEqual(reordered, first, "来源顺序不应改变快照身份");
assert.notEqual(later.id, first.id, "不同检索时间应生成新快照身份");
assert.notEqual(changed.id, first.id, "不同来源集合应生成新快照身份");
assert.match(
  first.id,
  /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
);

console.log(
  JSON.stringify({
    result: "stage-three pure checks passed",
    dateCases: dateCases.length,
    invalidCases: 9,
    snapshotId: first.id,
    sameSetSameTimestampIsStable: true,
    differentTimestampChangesIdentity: true,
    differentSourceSetChangesIdentity: true,
  }),
);
