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

  const envPath = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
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
  findOrCreateQuestion,
} = require(path.join(__dirname, "..", "lib", "question-service.ts"));

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.ok(url && key, "需要 Supabase 服务端环境变量");

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let created = 0;
  let reused = 0;
  let updated = 0;
  const synced = [];

  for (const topic of topics) {
    for (const item of topic.questions) {
      const stored = await findOrCreateQuestion(supabase, item.title);
      if (stored.created) created += 1;
      else reused += 1;

      const { error } = await supabase
        .from("questions")
        .update({
          summary: item.description,
          category: `${topic.title} · ${item.category}`,
          status: "published",
          updated_at: new Date().toISOString(),
        })
        .eq("id", stored.question.id);

      if (error) {
        throw new Error(
          `无法更新「${item.title}」的策展元数据：${error.message}`,
        );
      }

      updated += 1;
      synced.push({
        id: stored.question.id,
        slug: stored.question.slug,
        title: stored.question.title,
        topic: topic.title,
        created: stored.created,
      });
    }
  }

  assert.equal(synced.length, 72, "同步后正式问题数量应为72");
  assert.equal(
    new Set(synced.map((item) => item.id)).size,
    72,
    "同步后 questionId 必须唯一",
  );

  console.log(
    JSON.stringify(
      {
        result: "Topic question catalog synchronized",
        created,
        reused,
        updated,
        total: synced.length,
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
