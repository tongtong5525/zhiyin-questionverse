/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const baseUrl =
  process.env.QUESTIONVERSE_TEST_BASE || "http://127.0.0.1:3018";
const queries = [
  "人工智能",
  "机器学习",
  "关联规则",
  "神经网络",
  "教育技术",
];
const outputFile = path.join(
  process.cwd(),
  "shots",
  "phase-five-live-evidence.json",
);
const quotaIds = [
  "zhihu_search",
  "question_discovery",
  "zhida_openai",
];
const stopCodes = new Set([
  "AUTH_REQUIRED",
  "AUTH_INVALID",
  "RATE_LIMIT",
  "QUOTA_EXCEEDED",
  "NETWORK_ERROR",
  "TIMEOUT",
]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestJson(pathname, options) {
  const response = await fetch(new URL(pathname, baseUrl), {
    cache: "no-store",
    ...options,
  });
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { rawText: text.slice(0, 500) };
  }
  return { status: response.status, headers: response.headers, body };
}

async function queryQuota() {
  process.loadEnvFile(path.join(process.cwd(), ".env.local"));
  const credential = process.env.ZHIHU_ACCESS_SECRET?.trim();
  assert.ok(credential, "ZHIHU_ACCESS_SECRET 未配置");
  const url = new URL("https://developer.zhihu.com/api/v1/quota");
  url.searchParams.set("APIIDs", quotaIds.join(","));
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${credential}`,
      "X-Request-Timestamp": String(Math.floor(Date.now() / 1000)),
    },
    cache: "no-store",
  });
  const payload = await response.json();
  assert.equal(response.ok, true, `额度查询 HTTP ${response.status}`);
  assert.equal(payload.Code, 0, payload.Message);
  return (payload.Data || []).map(
    ({ APIID, APIName, TotalQuota, TotalUsed, RemainingQuota }) => ({
      APIID,
      APIName,
      TotalQuota,
      TotalUsed,
      RemainingQuota,
    }),
  );
}

function quotaMap(items) {
  return Object.fromEntries(items.map((item) => [item.APIID, item]));
}

function quotaDelta(before, after) {
  return Object.fromEntries(
    quotaIds.map((apiId) => [
      apiId,
      {
        usedBefore: before[apiId]?.TotalUsed ?? null,
        usedAfter: after[apiId]?.TotalUsed ?? null,
        changed:
          before[apiId] && after[apiId]
            ? after[apiId].TotalUsed - before[apiId].TotalUsed
            : null,
        remaining: after[apiId]?.RemainingQuota ?? null,
      },
    ]),
  );
}

function errorCode(body) {
  return body?.error?.code ?? body?.error?.Code ?? null;
}

function requestId(body) {
  return (
    body?.error?.requestId ??
    body?.RequestId ??
    body?.error?.RequestId ??
    null
  );
}

function inspectSearchPayload(query, payload) {
  assert.equal(payload.ok, true, `${query}: 搜索必须成功`);
  assert.ok(Array.isArray(payload.items), `${query}: items 必须为数组`);
  assert.ok(payload.items.length > 0, `${query}: 不能为空`);

  const sourceFieldsRequired = [
    "title",
    "excerpt",
    "author",
    "contentType",
    "publishedAt",
    "url",
  ];
  const rawRequired = [
    "Title",
    "ContentType",
    "ContentID",
    "ContentText",
    "Url",
    "VoteUpCount",
    "CommentCount",
    "AuthorName",
    "EditTime",
    "CreateTime",
    "AuthorityLevel",
    "RankingScore",
  ];
  const urls = [];
  const contentKinds = {};
  const domains = {};
  const depths = {};
  const knowledgeCategories = {};
  let explicitZeroVotes = 0;
  let explicitZeroComments = 0;
  let unknownVotes = 0;
  let unknownComments = 0;
  let unknownPublishedAt = 0;

  for (const item of payload.items) {
    for (const field of sourceFieldsRequired) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(item, field),
        `${query}: 缺少派生字段 ${field}`,
      );
      assert.notEqual(item[field], undefined, `${query}: ${field} 不得为 undefined`);
    }
    for (const field of rawRequired) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(item.raw ?? {}, field),
        `${query}: 缺少原始字段 ${field}`,
      );
      assert.notEqual(
        item.raw[field],
        undefined,
        `${query}: raw.${field} 不得为 undefined`,
      );
    }
    assert.match(item.url, /^https:\/\/(?:[^/]+\.)?zhihu\.com\//);
    urls.push(item.url);
    contentKinds[item.contentType] =
      (contentKinds[item.contentType] ?? 0) + 1;
    const domainKey = item.domain?.value ?? "browser-derived";
    const depthKey = item.depth?.value ?? "browser-derived";
    domains[domainKey] = (domains[domainKey] ?? 0) + 1;
    depths[depthKey] = (depths[depthKey] ?? 0) + 1;
    const category = item.knowledgeCategory?.value ?? "direct";
    knowledgeCategories[category] =
      (knowledgeCategories[category] ?? 0) + 1;
    if (item.voteUpCount === 0) explicitZeroVotes += 1;
    if (item.commentCount === 0) explicitZeroComments += 1;
    if (item.voteUpCount === null) unknownVotes += 1;
    if (item.commentCount === null) unknownComments += 1;
    if (item.publishedAt === "时间未知") unknownPublishedAt += 1;
  }

  assert.equal(new Set(urls).size, urls.length, `${query}: URL 必须唯一`);
  assert.ok(payload.meta?.knowledge, `${query}: 必须包含知识扩展元数据`);
  const knowledge = payload.meta.knowledge;
  assert.ok(
    knowledge.expansion.attemptedCalls <= 2,
    `${query}: 最多执行原查询 + 1 次扩展`,
  );

  return {
    ok: true,
    status: 200,
    query,
    retrievedAt: payload.retrievedAt,
    sourceCount: payload.items.length,
    cached: payload.meta.cached,
    provider: payload.meta.provider ?? "zhihu",
    expansion: knowledge.expansion,
    sources: knowledge.sources,
    categories: knowledge.categories,
    contentKinds,
    domains,
    depths,
    knowledgeCategories,
    fields: {
      allOriginalUrls: true,
      uniqueUrls: true,
      rawFieldsPreserved: true,
      explicitZeroVotes,
      explicitZeroComments,
      unknownVotes,
      unknownComments,
      unknownPublishedAt,
    },
    firstItems: payload.items.slice(0, 3).map((item) => ({
      title: item.title,
      author: item.author,
      contentType: item.contentType,
      publishedAt: item.publishedAt,
      voteUpCount: item.voteUpCount,
      commentCount: item.commentCount,
      url: item.url,
      domain: item.domain,
      depth: item.depth,
      knowledgeCategory: item.knowledgeCategory,
    })),
  };
}

async function resolveQuestion(query) {
  const response = await requestJson("/api/questions/resolve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ q: query }),
  });
  assert.equal(response.status === 200 || response.status === 201, true);
  assert.equal(response.body.ok, true, JSON.stringify(response.body));
  return {
    questionId: response.body.questionId,
    slug: response.body.slug,
    title: response.body.title,
    created: Boolean(response.body.created),
    httpStatus: response.status,
  };
}

async function main() {
  const startedAt = new Date().toISOString();
  const beforeQuota = await queryQuota();
  const cases = [];
  let recommendationStopCode = null;
  let answerStopCode = null;

  for (const query of queries) {
    const searchResponse = await requestJson(
      `/api/search?q=${encodeURIComponent(query)}&expand=1`,
    );
    if (!searchResponse.body?.ok) {
      const code = errorCode(searchResponse.body);
      cases.push({
        query,
        search: {
          ok: false,
          status: searchResponse.status,
          code,
          requestId: requestId(searchResponse.body),
          message: searchResponse.body?.error?.message ?? null,
        },
      });
      if (stopCodes.has(code)) break;
      continue;
    }

    const identity = await resolveQuestion(query);
    const search = inspectSearchPayload(query, searchResponse.body);
    let recommendation;
    let answer;

    if (recommendationStopCode) {
      recommendation = {
        skipped: true,
        reason: `同类测试已在 ${recommendationStopCode} 后停止`,
      };
    } else {
      const response = await requestJson(
        `/api/zhihu/question-discovery/recommendations?q=${encodeURIComponent(
          query,
        )}&count=5`,
      );
      if (response.body?.ok) {
        recommendation = {
          ok: true,
          status: response.status,
          count: response.body.items?.length ?? 0,
          cached: Boolean(response.body.meta?.cached),
          items: response.body.items ?? [],
        };
      } else {
        recommendation = {
          ok: false,
          status: response.status,
          code: errorCode(response.body),
          requestId: requestId(response.body),
          message: response.body?.error?.message ?? null,
        };
        if (stopCodes.has(recommendation.code)) {
          recommendationStopCode = recommendation.code;
        }
      }
    }

    if (answerStopCode) {
      answer = {
        skipped: true,
        reason: `同类测试已在 ${answerStopCode} 后停止`,
      };
    } else if (
      recommendation?.ok &&
      recommendation.items.length > 0
    ) {
      const questionUrl = recommendation.items[0].Url;
      const response = await requestJson(
        `/api/zhihu/question-discovery/answers?questionUrl=${encodeURIComponent(
          questionUrl,
        )}&offset=0&limit=10`,
      );
      if (response.body?.ok) {
        answer = {
          ok: true,
          status: response.status,
          questionUrl,
          count: response.body.items?.length ?? 0,
          cached: Boolean(response.body.meta?.cached),
          paging: response.body.paging ?? null,
          items: response.body.items ?? [],
        };
      } else {
        answer = {
          ok: false,
          status: response.status,
          questionUrl,
          code: errorCode(response.body),
          requestId: requestId(response.body),
          message: response.body?.error?.message ?? null,
        };
        if (stopCodes.has(answer.code)) {
          answerStopCode = answer.code;
        }
      }
    } else {
      answer = {
        skipped: true,
        reason: recommendation?.ok
          ? "问题推荐没有返回可用于摘要测试的真实问题"
          : "问题推荐未成功，未猜测问题 URL",
      };
    }

    cases.push({ query, identity, search, recommendation, answer });
    await sleep(180);
  }

  const afterQuota = await queryQuota();
  const before = quotaMap(beforeQuota);
  const after = quotaMap(afterQuota);
  const evidence = {
    result: "phase five live probe finished",
    startedAt,
    finishedAt: new Date().toISOString(),
    baseUrl,
    queries,
    beforeQuota,
    afterQuota,
    quotaDelta: quotaDelta(before, after),
    stopped: {
      recommendations: recommendationStopCode,
      answers: answerStopCode,
    },
    cases,
  };

  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.writeFileSync(outputFile, JSON.stringify(evidence, null, 2), "utf8");
  console.log(JSON.stringify(evidence, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
