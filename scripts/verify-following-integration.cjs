/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { loadEnvConfig } = require("@next/env");
const { createClient } = require("@supabase/supabase-js");

loadEnvConfig(process.cwd(), false);

const baseUrl =
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3011";
const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(supabaseUrl && serviceKey, "Supabase 服务端配置不可用");

const db = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function countRows(table) {
  const { count, error } = await db
    .from(table)
    .select("*", { count: "exact", head: true });
  assert.ifError(error);
  return count ?? 0;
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

async function followRequest(visitorId, method = "GET", body) {
  const response = await fetch(`${baseUrl}/api/follows`, {
    method,
    headers: {
      "x-questionverse-visitor": visitorId,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const payload = await response.json();
  assert.equal(response.status, 200, JSON.stringify(payload));
  assert.equal(payload.ok, true);
  return payload;
}

async function main() {
  const before = await counts();
  const visitorId = crypto.randomUUID();
  const temporaryQuestionIds = [];

  try {
    const empty = await followRequest(visitorId);
    assert.equal(empty.follows.length, 0, "临时访客最初应为空关注");

    const { data: questions, error } = await db
      .from("questions")
      .select("id,slug,title,category")
      .eq("status", "published")
      .order("updated_at", { ascending: false })
      .limit(3);
    assert.ifError(error);
    assert.equal(questions?.length, 3, "至少需要三个已发布问题");

    for (const question of questions) {
      temporaryQuestionIds.push(question.id);
      const followed = await followRequest(visitorId, "POST", {
        action: "follow",
        slug: question.slug,
        questionId: question.id,
      });
      assert.ok(
        followed.follows.some((record) => record.questionId === question.id),
        "关注响应缺少刚关注的问题",
      );
    }

    const populated = await followRequest(visitorId);
    assert.equal(populated.follows.length, 3, "三个问题应生成三条关注记录");
    assert.equal(
      new Set(populated.follows.map((record) => record.questionId)).size,
      3,
      "关注记录必须使用三个不同的问题 ID",
    );
    for (const record of populated.follows) {
      assert.ok(record.title);
      assert.ok(record.slug);
      assert.ok(record.category);
      assert.ok(record.followedAt);
      assert.ok(record.status);
      assert.ok("update" in record);
      assert.ok("updatedAt" in record);
      assert.ok("checkErrorCode" in record);
    }

    const removed = await followRequest(visitorId, "POST", {
      action: "unfollow",
      slug: populated.follows[0].slug,
      questionId: populated.follows[0].questionId,
    });
    assert.equal(removed.follows.length, 2, "取消关注后应剩两条信标");
    assert.equal(
      removed.follows.some(
        (record) => record.questionId === populated.follows[0].questionId,
      ),
      false,
      "被取消的问题必须从列表移除",
    );

    for (const record of removed.follows) {
      await followRequest(visitorId, "POST", {
        action: "unfollow",
        slug: record.slug,
        questionId: record.questionId,
      });
    }
    assert.equal(
      (await followRequest(visitorId)).follows.length,
      0,
      "清理后临时访客应回到空关注",
    );

    const { data: existingFollow, error: existingError } = await db
      .from("follows")
      .select("visitor_id")
      .eq("status", "up_to_date")
      .limit(1)
      .maybeSingle();
    assert.ifError(existingError);
    if (existingFollow?.visitor_id) {
      const existing = await followRequest(existingFollow.visitor_id);
      assert.ok(existing.follows.length > 0, "现有访客关注列表不应为空");
      assert.ok(
        existing.follows.every((record) => record.questionId && record.category),
        "现有访客记录也必须携带真实问题 ID 与分类",
      );
    }

    const page = await fetch(`${baseUrl}/following`, {
      redirect: "manual",
    });
    assert.equal(page.status, 200, "关注页应正常打开");
    const html = await page.text();
    assert.ok(html.includes("following-trea-stage"), "关注页缺少 Trea 外壳");

    const runtime = await fetch(
      `${baseUrl}/trea-runtime/following-runtime/index.html`,
    );
    assert.equal(runtime.status, 200, "Trea 运行体应正常打开");
    const runtimeHtml = await runtime.text();
    assert.ok(runtimeHtml.includes('id="starfield"'));
    assert.ok(runtimeHtml.includes('id="stageFx"'));
    assert.ok(runtimeHtml.includes('id="beamPath"'));
    assert.ok(!runtimeHtml.includes("UNUSED_TREA_PREVIEW"));
    assert.ok(!runtimeHtml.includes("量子纠缠真的能传递信息吗"));

    for (const route of ["/", "/explore", "/me"]) {
      const response = await fetch(`${baseUrl}${route}`, {
        redirect: "manual",
      });
      assert.equal(response.status, 200, `${route} 不应受到关注页接入影响`);
    }

    const after = await counts();
    assert.deepEqual(after, before, "测试前后的数据库行数必须一致");

    console.log(
      JSON.stringify({
        result: "following API and runtime checks passed",
        temporaryVisitorRecordsRemoved: true,
        countsBefore: before,
        countsAfter: after,
      }),
    );
  } finally {
    await db.from("follows").delete().eq("visitor_id", visitorId);
    if (temporaryQuestionIds.length > 0) {
      const { count } = await db
        .from("follows")
        .select("*", { count: "exact", head: true })
        .eq("visitor_id", visitorId);
      assert.equal(count, 0, "临时关注记录必须清理干净");
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
