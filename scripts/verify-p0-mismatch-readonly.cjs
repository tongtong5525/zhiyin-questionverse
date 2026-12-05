/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

const appBase = process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3001";
const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(supabaseUrl && serviceKey, "需要 Supabase 服务端环境变量");

const questionA = "大学毕业后应该考研还是直接工作？";
const questionBId = "00000000-0000-4000-8000-000000000001";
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

async function counts() {
  return {
    questions: await countRows("questions"),
    sources: await countRows("sources"),
    snapshots: await countRows("snapshots"),
    follows: await countRows("follows"),
  };
}

async function main() {
  const before = await counts();
  const normalize = (value) =>
    String(value || "")
      .normalize("NFKC")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[\s，,、；;：:.。!?！？…·]+$/u, "")
      .trim();
  const questions = await fetch(
    `${supabaseUrl}/rest/v1/questions?select=id,title&limit=1000`,
    { headers },
  ).then((response) => response.json());
  const questionAId = questions.find(
    (item) => normalize(item.title) === normalize(questionA),
  )?.id;
  assert.ok(questionAId, "现有 A 问题记录不存在");
  const query = new URLSearchParams({
    q: questionA,
    questionId: questionBId,
  });

  const treaResponse = await fetch(
    `${appBase}/api/trea-journey?${query.toString()}`,
    { cache: "no-store" },
  );
  const treaPayload = await treaResponse.json();

  const resolveResponse = await fetch(
    `${appBase}/api/questions/resolve`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        q: questionA,
        questionId: questionBId,
      }),
      cache: "no-store",
    },
  );
  const resolvePayload = await resolveResponse.json();

  const followResponse = await fetch(`${appBase}/api/live-follow`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-questionverse-visitor": randomUUID(),
    },
    body: JSON.stringify({
      query: questionA,
      questionId: questionBId,
    }),
    cache: "no-store",
  });
  const followPayload = await followResponse.json();

  const exploreResponse = await fetch(
    `${appBase}/explore?${query.toString()}`,
    { cache: "no-store" },
  );
  const exploreHtml = await exploreResponse.text();
  const timelineResponse = await fetch(
    `${appBase}/timeline?${query.toString()}`,
    { cache: "no-store" },
  );
  const timelineHtml = await timelineResponse.text();
  const epochMismatchResponse = await fetch(
    `${appBase}/question/postgrad-or-job/epoch-echo?${query.toString()}`,
    { cache: "no-store" },
  );
  const epochMismatchHtml = await epochMismatchResponse.text();

  const qOnlyQuery = new URLSearchParams({ q: questionA });
  const exploreCanonical = await fetch(
    `${appBase}/explore?${qOnlyQuery.toString()}`,
    { cache: "no-store" },
  );
  const exploreQOnlyHtml = await exploreCanonical.text();
  const timelineQOnly = await fetch(
    `${appBase}/timeline?${qOnlyQuery.toString()}`,
    { cache: "no-store" },
  );
  const timelineQOnlyHtml = await timelineQOnly.text();
  const timeMachineQOnly = await fetch(
    `${appBase}/question/postgrad-or-job/time-machine?${qOnlyQuery.toString()}`,
    { cache: "no-store" },
  );
  const timeMachineQOnlyHtml = await timeMachineQOnly.text();
  const factorsQOnly = await fetch(
    `${appBase}/question/postgrad-or-job/factors?${qOnlyQuery.toString()}`,
    { cache: "no-store" },
  );
  const factorsQOnlyHtml = await factorsQOnly.text();
  const collisionDetailQOnly = await fetch(
    `${appBase}/question/postgrad-or-job/collision/degree?${qOnlyQuery.toString()}`,
    { cache: "no-store" },
  );
  const collisionDetailQOnlyHtml = await collisionDetailQOnly.text();
  const bareExhibition = await fetch(
    `${appBase}/exhibition/ai-teacher`,
    { cache: "no-store" },
  );
  const bareExhibitionHtml = await bareExhibition.text();

  const after = await counts();

  assert.equal(treaResponse.status, 409);
  assert.equal(treaPayload.ok, false);
  assert.equal(resolveResponse.status, 409);
  assert.equal(resolvePayload.ok, false);
  assert.equal(followResponse.status, 409);
  assert.equal(followPayload.ok, false);
  assert.ok(exploreHtml.includes("问题身份校验未通过"));
  assert.ok(timelineHtml.includes("问题身份校验未通过"));
  assert.ok(epochMismatchHtml.includes("问题身份校验未通过"));
  assert.ok(!epochMismatchHtml.includes("trae-epoch-shell"));
  assert.equal(exploreCanonical.status, 200);
  assert.ok(exploreQOnlyHtml.includes(questionAId));
  assert.ok(timelineQOnlyHtml.includes(`questionId=${questionAId}`));
  assert.ok(
    timeMachineQOnlyHtml.includes(`questionId=${questionAId}`),
    "q-only 时光机页面没有在服务端解析 questionId",
  );
  assert.ok(
    factorsQOnlyHtml.includes(`questionId=${questionAId}`),
    "q-only 成因页面没有在服务端解析 questionId",
  );
  assert.ok(
    collisionDetailQOnlyHtml.includes(`questionId=${questionAId}`),
    "旧碰撞详情入口没有携带 questionId",
  );
  assert.equal(bareExhibition.status, 200);
  assert.ok(
    bareExhibitionHtml.includes("问题身份校验未通过"),
    "裸展厅缺少身份时必须显示明确空状态",
  );
  assert.ok(
    !bareExhibitionHtml.includes(questionBId),
    "裸展厅不得自动落入固定 AI 教师问题",
  );
  assert.deepEqual(after, before);

  console.log(
    JSON.stringify({
      result: "P0 mismatch read-only checks passed",
      treaStatus: treaResponse.status,
      resolveStatus: resolveResponse.status,
      liveFollowStatus: followResponse.status,
      exploreRenderedError: true,
      timelineRenderedError: true,
      epochShellBlockedBeforeRender: true,
      qOnlyPagesResolvedId: true,
      collisionDetailKeepsId: true,
      bareExhibitionRejected: true,
      countsBefore: before,
      countsAfter: after,
    }),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
