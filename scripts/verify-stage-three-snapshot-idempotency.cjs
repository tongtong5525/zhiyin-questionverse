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

const retrievedAt = "2026-11-21T12:00:00.000Z";
const searchResult = {
  ok: true,
  query: "测试问题",
  retrievedAt,
  items: [
    {
      id: "source-1",
      title: "来源一",
      author: "作者一",
      authorBadge: "",
      contentType: "知乎回答",
      excerpt: "稳定摘要",
      url: "https://www.zhihu.com/question/1/answer/1",
      publishedAt: "2026/11/20",
      voteUpCount: 1,
      commentCount: 0,
    },
  ],
  meta: {
    count: 1,
    searchHashId: "fixed-search",
    cached: true,
  },
};

class ZhihuSearchError extends Error {}

const originalLoad = Module._load;
Module._load = function loadWithMocks(request, parent, isMain) {
  if (request === "server-only") return {};
  if (
    request === "./zhihu-cli" &&
    parent?.filename.endsWith("snapshot-service.ts")
  ) {
    return {
      ZhihuSearchError,
      searchZhihuLive: async () => structuredClone(searchResult),
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

class MockSupabase {
  constructor() {
    this.snapshots = [];
    this.snapshotSources = [];
  }

  from(table) {
    return new MockQuery(this, table);
  }
}

class MockQuery {
  constructor(database, table) {
    this.database = database;
    this.table = table;
    this.operation = "select";
    this.columns = "";
    this.payload = null;
    this.conditions = {};
  }

  select(columns) {
    this.columns = columns;
    return this;
  }

  insert(payload) {
    this.operation = "insert";
    this.payload = payload;
    return this;
  }

  upsert(payload) {
    this.operation = "upsert";
    this.payload = payload;
    return this;
  }

  update(payload) {
    this.operation = "update";
    this.payload = payload;
    return this;
  }

  eq(field, value) {
    this.conditions[field] = value;
    return this;
  }

  order() {
    return this;
  }

  limit() {
    return this;
  }

  async maybeSingle() {
    return this.execute("maybeSingle");
  }

  async single() {
    return this.execute("single");
  }

  then(resolve, reject) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }

  execute(mode) {
    if (this.table === "snapshots") {
      if (this.operation === "insert") {
        const existing = this.database.snapshots.find(
          (snapshot) => snapshot.id === this.payload.id,
        );
        if (existing) {
          return {
            data: null,
            error: { code: "23505", message: "duplicate key" },
          };
        }
        this.database.snapshots.push({ ...this.payload });
        return { data: { id: this.payload.id }, error: null };
      }

      if (this.conditions.id) {
        const found = this.database.snapshots.find(
          (snapshot) =>
            snapshot.id === this.conditions.id &&
            (!this.conditions.status ||
              snapshot.status === this.conditions.status),
        );
        return { data: found ? { id: found.id } : null, error: null };
      }

      if (mode === "maybeSingle") {
        const found = [...this.database.snapshots]
          .reverse()
          .find(
            (snapshot) =>
              snapshot.question_id === this.conditions.question_id &&
              snapshot.status === this.conditions.status,
          );
        return { data: found ? { id: found.id } : null, error: null };
      }
    }

    if (this.table === "sources" && this.operation === "upsert") {
      return {
        data: this.payload.map((source, index) => ({
          id: `db-source-${index + 1}`,
          url: source.url,
        })),
        error: null,
      };
    }

    if (this.table === "snapshot_sources") {
      if (this.operation === "upsert") {
        for (const source of this.payload) {
          const existingIndex = this.database.snapshotSources.findIndex(
            (item) =>
              item.snapshot_id === source.snapshot_id &&
              item.source_id === source.source_id,
          );
          if (existingIndex >= 0) {
            this.database.snapshotSources[existingIndex] = { ...source };
          } else {
            this.database.snapshotSources.push({ ...source });
          }
        }
        return { data: null, error: null };
      }

      if (mode) {
        return { data: [], error: null };
      }

      return {
        data: this.database.snapshotSources
          .filter(
            (source) =>
              source.snapshot_id === this.conditions.snapshot_id,
          )
          .map((source) => ({
            source_id: source.source_id,
            content_fingerprint: source.content_fingerprint,
          })),
        error: null,
      };
    }

    if (this.table === "questions" && this.operation === "update") {
      return { data: null, error: null };
    }

    throw new Error(
      `未模拟的数据库操作：${this.table}/${this.operation}/${mode || "await"}`,
    );
  }
}

async function main() {
  const database = new MockSupabase();
  const { checkQuestionSnapshot } = require(
    path.join(__dirname, "..", "lib", "snapshot-service.ts"),
  );
  const question = {
    id: "e677e735-7e54-4d1a-ad79-3240bdb4d5fe",
    title: "测试问题",
    slug: "test-question",
  };

  const [first, concurrentRetry] = await Promise.all([
    checkQuestionSnapshot(database, question),
    checkQuestionSnapshot(database, question),
  ]);
  const sequentialRetry = await checkQuestionSnapshot(database, question);

  assert.equal(database.snapshots.length, 1, "并发重试不能创建第二个快照");
  assert.equal(
    database.snapshotSources.length,
    1,
    "快照来源关联也必须幂等",
  );
  assert.equal(first.snapshotId, concurrentRetry.snapshotId);
  assert.equal(first.snapshotId, sequentialRetry.snapshotId);
  assert.equal(sequentialRetry.status, "up_to_date");

  console.log(
    JSON.stringify({
      result: "stage-three snapshot idempotency checks passed",
      snapshotId: first.snapshotId,
      snapshotRows: database.snapshots.length,
      snapshotSourceRows: database.snapshotSources.length,
      concurrentRetryReusedSameId: true,
      sequentialRetryStatus: sequentialRetry.status,
      productionWritesPerformed: false,
    }),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
