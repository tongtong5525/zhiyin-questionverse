/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");
const { createClient } = require("@supabase/supabase-js");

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

function loadLocalEnvironment() {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return;
  }
  for (const line of fs
    .readFileSync(path.join(__dirname, "..", ".env.local"), "utf8")
    .split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match || process.env[match[1]]) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[match[1]] = value;
  }
}

loadLocalEnvironment();

const { topics } = require(path.join(
  __dirname,
  "..",
  "lib",
  "topic-catalog.ts",
));
const {
  findStoredQuestion,
} = require(path.join(__dirname, "..", "lib", "question-service.ts"));

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.ok(url && key, "需要 Supabase 服务端环境变量");
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const foundIds = new Set();
  const themeCounts = {};
  for (const topic of topics) {
    themeCounts[topic.title] = topic.questions.length;
    for (const item of topic.questions) {
      const stored = await findStoredQuestion(supabase, {
        q: item.title,
      });
      assert.ok(stored, `数据库中缺少“${item.title}”`);
      assert.ok(
        !foundIds.has(stored.id),
        `多个主题错误复用了同一个问题 ID：${stored.id}`,
      );
      foundIds.add(stored.id);
    }
  }
  assert.equal(foundIds.size, 72);

  const { count, error } = await supabase
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("status", "published");
  assert.ifError(error);

  console.log(
    JSON.stringify(
      {
        result: "Topic catalog database checks passed",
        catalogQuestions: foundIds.size,
        publishedQuestions: count,
        themeCounts,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
