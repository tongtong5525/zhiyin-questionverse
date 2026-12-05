/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { loadEnvConfig } = require("@next/env");

loadEnvConfig(process.cwd(), false);

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(supabaseUrl && serviceKey, "Supabase 服务端配置不可用");

const headers = {
  apikey: serviceKey,
  Authorization: `Bearer ${serviceKey}`,
};

async function countRows(table) {
  const response = await fetch(
    `${supabaseUrl}/rest/v1/${table}?select=id&limit=1`,
    {
      headers: { ...headers, Prefer: "count=exact" },
    },
  );
  assert.ok(response.ok, `无法读取 ${table} 计数`);
  const range = response.headers.get("content-range") || "";
  return Number(range.split("/")[1] || 0);
}

async function main() {
  const counts = {
    questions: await countRows("questions"),
    sources: await countRows("sources"),
    snapshots: await countRows("snapshots"),
    follows: await countRows("follows"),
    garden_explorations: await countRows("garden_explorations"),
  };

  assert.deepEqual(counts, {
    questions: 5,
    sources: 30,
    snapshots: 6,
    follows: 1,
    garden_explorations: 2,
  });

  const knownIds = [
    "e677e735-7e54-4d1a-ad79-3240bdb4d5fe",
    "00000000-0000-4000-8000-000000000001",
    "85fd5a03-6644-4047-a934-56b16eb93480",
  ];
  const questionsResponse = await fetch(
    `${supabaseUrl}/rest/v1/questions?select=id,title&id=in.(${knownIds.join(
      ",",
    )})`,
    { headers },
  );
  assert.ok(questionsResponse.ok, "无法读取已知问题记录");
  const questions = await questionsResponse.json();
  assert.equal(questions.length, 3, "三条已知问题记录不应被删除");

  const gardenIds = [
    "df05c08a-1bbc-4721-8fc1-d3a780e7f116",
    "7a4978fb-bec1-4a81-b851-d9358ae90e54",
  ];
  const gardensResponse = await fetch(
    `${supabaseUrl}/rest/v1/garden_explorations?select=id,question_id,growth_triggered_at&id=in.(${gardenIds.join(
      ",",
    )})`,
    { headers },
  );
  assert.ok(gardensResponse.ok, "无法读取已知探索记录");
  const gardens = await gardensResponse.json();
  assert.equal(gardens.length, 2, "两条已知花园探索记录不应被删除");

  console.log(
    JSON.stringify({
      result: "stage-three database counts unchanged",
      counts,
      knownQuestionIdsPresent: questions.map((question) => question.id),
      knownGardenExplorationsPresent: gardens.map((garden) => garden.id),
      writesPerformed: false,
    }),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
