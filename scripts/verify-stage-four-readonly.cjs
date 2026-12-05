/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadEnvConfig } = require("@next/env");

loadEnvConfig(process.cwd(), false);

const appBase =
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3001";
const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(supabaseUrl && serviceKey, "需要 Supabase 服务端环境变量");

const questionA = "大学毕业后应该考研还是直接工作？";
const questionB = "AI 会取代教师吗？";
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
    garden_explorations: await countRows("garden_explorations"),
  };
}

async function request(pathname) {
  const response = await fetch(`${appBase}${pathname}`, {
    cache: "no-store",
    redirect: "manual",
  });
  const body = await response.text();
  return {
    status: response.status,
    location: response.headers.get("location") || "",
    body,
  };
}

function routeWithIdentity(route, q, questionId = "") {
  const params = new URLSearchParams({ q });
  if (questionId) params.set("questionId", questionId);
  return `${route}?${params.toString()}`;
}

function normalize(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s，,、；;：:.。!?！？…·]+$/u, "")
    .trim();
}

function assertRedirect(result, expectedPath, questionId, label) {
  assert.equal(result.status, 307, `${label} 应使用临时兼容跳转`);
  const location = new URL(result.location, appBase);
  assert.equal(location.pathname, expectedPath, `${label} 跳错正式页`);
  assert.equal(
    normalize(location.searchParams.get("q")),
    normalize(questionA),
    `${label} 丢失 q`,
  );
  assert.equal(
    location.searchParams.get("questionId"),
    questionId,
    `${label} 丢失 questionId`,
  );
}

function assertCanonicalPage(result, expectedPath, questionId, label) {
  assert.equal(result.status, 200);
  assert.ok(
    result.body.includes("NEXT_REDIRECT"),
    `${label} 没有触发服务端规范化跳转`,
  );
  assert.ok(
    result.body.includes(questionId),
    `${label} 没有在兼容跳转中携带 questionId`,
  );
  assert.ok(
    result.body.includes(expectedPath),
    `${label} 没有跳向正式页面`,
  );
}

async function main() {
  const before = await counts();
  const questions = await fetch(
    `${supabaseUrl}/rest/v1/questions?select=id,title&limit=1000`,
    { headers },
  ).then((response) => response.json());
  const questionAId = questions.find(
    (item) => normalize(item.title) === normalize(questionA),
  )?.id;
  assert.ok(questionAId, "现有 A 问题记录不存在");

  const legacyRoot = await request(
    routeWithIdentity("/question/postgrad-or-job", questionA),
  );
  assertRedirect(legacyRoot, "/overview", questionAId, "旧六阶段根入口");

  const legacyRootBare = await request("/question/postgrad-or-job");
  assert.ok(legacyRootBare.body.includes("问题身份校验未通过"));
  assert.ok(!legacyRootBare.body.includes(questionA));

  const overviewQOnly = await request(
    routeWithIdentity("/overview", questionA),
  );
  assertCanonicalPage(
    overviewQOnly,
    "/overview",
    questionAId,
    "观点速览 q-only",
  );

  const overviewBare = await request("/overview");
  assert.ok(overviewBare.body.includes("问题身份校验未通过"));

  const overviewMismatch = await request(
    routeWithIdentity("/overview", questionA, questionBId),
  );
  assert.ok(overviewMismatch.body.includes("问题身份校验未通过"));
  assert.ok(!overviewMismatch.body.includes("overview-map"));

  const timelineQOnly = await request(
    routeWithIdentity("/timeline", questionA),
  );
  assertCanonicalPage(
    timelineQOnly,
    "/timeline",
    questionAId,
    "时间轴 q-only",
  );

  const timelineSlugOnly = await request("/timeline?slug=ai-teacher");
  assert.ok(timelineSlugOnly.body.includes("时间轴还没有可显示的当前问题"));
  assert.ok(!timelineSlugOnly.body.includes(questionBId));

  const timelineMismatch = await request(
    routeWithIdentity("/timeline", questionA, questionBId),
  );
  assert.ok(timelineMismatch.body.includes("问题身份校验未通过"));

  const collisionDetail = await request(
    `${routeWithIdentity(
      "/question/postgrad-or-job/collision/degree",
      questionA,
    )}&left=degree&right=experience`,
  );
  assertRedirect(
    collisionDetail,
    "/question/postgrad-or-job/collision",
    questionAId,
    "旧碰撞详情",
  );

  const collisionCompare = await request(
    routeWithIdentity(
      "/question/postgrad-or-job/collision/compare",
      questionA,
      questionAId,
    ),
  );
  assertRedirect(
    collisionCompare,
    "/question/postgrad-or-job/collision",
    questionAId,
    "旧碰撞比较",
  );

  const demoReport = await request(
    routeWithIdentity("/report/2026-11-10-demo", questionA, questionAId),
  );
  assertRedirect(demoReport, "/timeline", questionAId, "旧演示报告");

  const bareExhibition = await request("/exhibition/ai-teacher");
  assert.ok(bareExhibition.body.includes("问题身份校验未通过"));
  assert.ok(!bareExhibition.body.includes(questionBId));

  const validExhibition = await request(
    routeWithIdentity("/exhibition/ai-teacher", questionB, questionBId),
  );
  assert.equal(validExhibition.status, 200);
  assert.ok(validExhibition.body.includes(questionBId));

  const crossQuestionExhibition = await request(
    routeWithIdentity(
      "/exhibition/ai-teacher",
      questionA,
      questionAId,
    ),
  );
  assert.ok(crossQuestionExhibition.body.includes("问题身份校验未通过"));

  const treaWithoutQuestion = await fetch(`${appBase}/api/trea-journey`, {
    cache: "no-store",
  });
  const treaWithoutQuestionPayload = await treaWithoutQuestion.json();
  assert.equal(treaWithoutQuestion.status, 409);
  assert.equal(treaWithoutQuestionPayload.ok, false);
  assert.equal(
    treaWithoutQuestionPayload.error.code,
    "QUESTION_ID_REQUIRED",
  );

  const retiredScene = await request(
    "/trea-runtime/epoch-echo/scene-1-time.html",
  );
  assert.ok(
    retiredScene.status === 410 || retiredScene.status === 404,
    "旧非 v2 时代回声仍可从公开 URL 运行",
  );
  assert.ok(!retiredScene.body.includes("敦煌"));

  const v2Scene = await request(
    "/trea-runtime/epoch-echo/scene-1-time-v2.html",
  );
  assert.equal(v2Scene.status, 200);
  assert.ok(v2Scene.body.includes("epoch-safe.js"));

  const traeAliasVariants = [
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
    "/trae/epoch-echo//guard///%2e%2e//scene-3-archive.html",
  ];
  const traeAliasResults = [];
  for (const variant of traeAliasVariants) {
    const result = await request(variant);
    traeAliasResults.push({ path: variant, status: result.status });
    assert.notEqual(result.status, 200, `错误 /trae 目录仍可访问：${variant}`);
    assert.ok(!result.body.includes("/trae/epoch-echo/assets/core.js"));
    assert.ok(!result.body.includes("敦煌"));
    assert.ok(!result.body.includes("scene-1-time.html"));
  }

  for (const formalScene of [
    "scene-1-time-v2.html",
    "scene-2-voices-v2.html",
    "scene-3-archive-v2.html",
    "scene-4-blank-v2.html",
  ]) {
    const result = await request(
      `/trea-runtime/epoch-echo/${formalScene}`,
    );
    assert.equal(result.status, 200, `正式 v2 场景被误伤：${formalScene}`);
    assert.ok(result.body.includes("epoch-safe.js"));
  }

  const projectRoot = path.join(__dirname, "..");
  assert.equal(
    fs.existsSync(path.join(projectRoot, "public", "trae")),
    false,
    "错误目录 public/trae 必须完整删除",
  );
  for (const retired of [
    "scene-1-time.html",
    "scene-2-voices.html",
    "scene-3-archive.html",
    "scene-4-blank.html",
  ]) {
    assert.equal(
      fs.existsSync(
        path.join(
          projectRoot,
          "public",
          "trea",
          "epoch-echo",
          retired,
        ),
      ),
      false,
      `旧场景文件仍在 public：${retired}`,
    );
  }
  for (const removedSource of [
    "app/components/deep-question-experience.tsx",
    "app/components/deep-question-journey.tsx",
    "app/components/deep-journey/collision-detail-page.tsx",
    "app/components/deep-journey/collision-compare-page.tsx",
    "app/components/deep-journey/epoch-echo-stage.tsx",
    "app/components/deep-journey/factors-stage.tsx",
    "app/components/deep-journey/collision-stage.tsx",
    "app/components/deep-journey/rethink-stage.tsx",
    "lib/deep-question-data.ts",
    "lib/deep-question-journey-data.ts",
    "lib/curated-time-sources.ts",
  ]) {
    assert.equal(
      fs.existsSync(path.join(projectRoot, removedSource)),
      false,
      `旧静态阶段链仍存在：${removedSource}`,
    );
  }

  const staticRoot = path.join(projectRoot, ".next", "static");
  assert.ok(
    fs.existsSync(staticRoot),
    "生产构建静态目录不存在，请先执行 next build",
  );
  const staticFiles = fs.readdirSync(staticRoot, {
    recursive: true,
    withFileTypes: true,
  });
  for (const entry of staticFiles) {
    if (!entry.isFile() || !/\.(css|js)$/u.test(entry.name)) continue;
    const filePath = path.join(entry.parentPath, entry.name);
    const content = fs.readFileSync(filePath, "utf8");
    assert.ok(
      !content.includes(".explore-dashboard"),
      `生产静态产物仍包含旧首页面板选择器：${filePath}`,
    );
    assert.ok(
      !content.includes("04 / 成团探索"),
      `生产静态产物仍包含旧首页面板文案：${filePath}`,
    );
  }

  const after = await counts();
  assert.deepEqual(after, before);
  assert.deepEqual(before, {
    questions: 5,
    sources: 30,
    snapshots: 6,
    follows: 1,
    garden_explorations: 2,
  });

  console.log(
    JSON.stringify({
      result: "Stage 4 legacy entry checks passed",
      questionAId,
      legacyRoot: legacyRoot.location,
      overview: overviewQOnly.location,
      timeline: timelineQOnly.location,
      collision: collisionDetail.location,
      demoReport: demoReport.location,
      bareExhibitionRejected: true,
      retiredSceneStatus: retiredScene.status,
      v2SceneStatus: v2Scene.status,
      traeAliasResults,
      countsBefore: before,
      countsAfter: after,
      writesPerformed: false,
    }),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
