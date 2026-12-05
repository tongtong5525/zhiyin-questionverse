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
  const first = await findStoredQuestion(supabase, {
    q: "  年轻人为什么不愿意结婚？？ ",
  });
  const second = await findStoredQuestion(supabase, {
    q: "年轻人为什么不愿意结婚",
  });

  assert.ok(first);
  assert.ok(second);
  assert.equal(first.id, second.id);
  assert.equal(first.slug, second.slug);

  const byId = await findStoredQuestion(supabase, {
    questionId: first.id,
    q: "不匹配的文本不应覆盖 questionId",
  });
  assert.equal(byId?.id, first.id);

  console.log(
    `P0 database checks passed (${first.slug}, read-only)`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
