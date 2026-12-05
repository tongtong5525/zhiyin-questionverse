// eslint-disable-next-line @typescript-eslint/no-require-imports
const assert = require("node:assert/strict");

async function main() {
  const { normalizeSearchItem } = await import(
    "../lib/zhihu-search-contract.ts"
  );
  const { buildPersistedSourceRow } = await import(
    "../lib/snapshot-source-mapping.ts"
  );
  const {
    classifyDiscoveryFetchError,
    classifyDiscoveryHttpStatus,
    normalizeQuestionUrlForRequest,
    parseAnswerItems,
    parsePaging,
    parseRecommendationItems,
    questionDiscoveryLimitCode,
    questionUrlCacheKey,
  } = await import("../lib/zhihu-discovery-contract.ts");
  const { TtlInflightCache } = await import("../lib/ttl-inflight-cache.ts");

  const mapped = normalizeSearchItem({
    Title: "机器学习怎么入门？ - 知乎",
    Headline: "从概念到实践的真实标题字段",
    ContentType: "Answer",
    ContentID: "answer-1",
    ContentText: "先理解<em>机器学习</em>，再比较方法。",
    Url:
      "https://www.zhihu.com/answer/answer-1?utm_medium=openapi_platform&utm_source=test",
    VoteUpCount: 0,
    CommentCount: undefined,
    AuthorName: "真实作者",
    AuthorSignature: "计算机科学话题优秀答主",
    EditTime: 1_720_000_000,
    CreateTime: 1_710_000_000,
    AuthorityLevel: "3",
    RankingScore: 0.98,
    CommentInfoList: [{ Content: "真实精选评论" }],
  });
  assert.equal(mapped.raw.Title, "机器学习怎么入门？ - 知乎");
  assert.equal(mapped.raw.Headline, "从概念到实践的真实标题字段");
  assert.equal(mapped.raw.ContentID, "answer-1");
  assert.equal(mapped.raw.VoteUpCount, 0);
  assert.equal(mapped.raw.CommentCount, null);
  assert.equal(mapped.raw.AuthorSignature, "计算机科学话题优秀答主");
  assert.equal(mapped.raw.CreateTime, 1_710_000_000);
  assert.equal(mapped.raw.EditTime, 1_720_000_000);
  assert.equal(mapped.raw.AuthorityLevel, "3");
  assert.equal(mapped.raw.RankingScore, 0.98);
  assert.deepEqual(mapped.raw.CommentInfoList, [
    { Content: "真实精选评论" },
  ]);
  assert.equal(mapped.title, "机器学习怎么入门？");
  assert.equal(mapped.excerpt, "先理解机器学习，再比较方法。");
  assert.equal(mapped.excerptBasis, "ContentText");
  assert.equal(mapped.timeBasis, "CreateTime");
  assert.equal(mapped.voteUpCount, 0);
  assert.equal(mapped.commentCount, null);
  assert.equal(
    mapped.url,
    "https://www.zhihu.com/answer/answer-1",
  );
  assert.ok(mapped.raw.Url.includes("utm_source=test"));

  const missing = normalizeSearchItem({
    ContentType: "Answer",
    Url: "https://www.zhihu.com/answer/missing",
  });
  assert.equal(missing.raw.Title, null);
  assert.equal(missing.raw.VoteUpCount, null);
  assert.equal(missing.raw.CommentCount, null);
  assert.equal(missing.raw.RankingScore, null);
  assert.equal(missing.raw.AuthorityLevel, null);
  assert.equal(missing.title, "标题未知");
  assert.equal(missing.author, "作者未知");
  assert.equal(missing.excerpt, "摘要未知");
  assert.equal(missing.publishedAt, "时间未知");
  assert.equal(missing.timeBasis, null);

  const persisted = buildPersistedSourceRow(
    "00000000-0000-4000-8000-000000000001",
    mapped,
    "2026-11-24T14:00:00.000Z",
    null,
  );
  assert.deepEqual(persisted.raw_payload, mapped.raw);
  assert.equal(persisted.vote_up_count, 0);
  assert.equal("comment_count" in persisted, false);
  const persistedMissing = buildPersistedSourceRow(
    "00000000-0000-4000-8000-000000000001",
    missing,
    "2026-11-24T14:00:00.000Z",
    null,
  );
  assert.equal("vote_up_count" in persistedMissing, false);
  assert.equal("comment_count" in persistedMissing, false);
  assert.equal(persistedMissing.raw_payload.VoteUpCount, null);

  const recommendations = parseRecommendationItems({
    Items: [
      {
        Title: "如何系统学习机器学习？",
        Url: "https://www.zhihu.com/question/1001",
      },
      {
        Title: "机器学习有哪些经典算法？",
        Url: "https://www.zhihu.com/question/1002?utm_source=openapi",
      },
      {
        Title: "这个链接不是知乎问题",
        Url: "https://example.com/question/1003",
      },
      {
        Title: "",
        Url: "https://www.zhihu.com/question/1004",
      },
    ],
  });
  assert.deepEqual(recommendations, [
    {
      Title: "如何系统学习机器学习？",
      Url: "https://www.zhihu.com/question/1001",
    },
    {
      Title: "机器学习有哪些经典算法？",
      Url: "https://www.zhihu.com/question/1002?utm_source=openapi",
    },
  ]);
  assert.equal(
    normalizeQuestionUrlForRequest(
      "https://www.zhihu.com/question/1001",
    ),
    "https://www.zhihu.com/question/1001",
  );
  assert.equal(
    normalizeQuestionUrlForRequest(
      "javascript:alert(1)//https://www.zhihu.com/question/1",
    ),
    null,
  );
  assert.equal(
    questionUrlCacheKey(
      "https://www.zhihu.com/question/1001?utm_source=openapi#answer",
    ),
    "https://www.zhihu.com/question/1001",
  );

  const answers = parseAnswerItems({
    Items: [
      {
        ContentType: "Answer",
        ContentToken: "token-1",
        Url: "https://www.zhihu.com/question/1/answer/1",
        Summary: "服务端返回的摘要原文。",
      },
      {
        ContentType: undefined,
        ContentToken: undefined,
        Url: "https://www.zhihu.com/answer/2",
        Summary: "字段缺失仍保留真实摘要。",
      },
      {
        Url: "https://www.zhihu.com/answer/3",
        Summary: "",
      },
    ],
  });
  assert.deepEqual(answers, [
    {
      ContentType: "Answer",
      ContentToken: "token-1",
      Url: "https://www.zhihu.com/question/1/answer/1",
      Summary: "服务端返回的摘要原文。",
    },
    {
      ContentType: null,
      ContentToken: null,
      Url: "https://www.zhihu.com/answer/2",
      Summary: "字段缺失仍保留真实摘要。",
    },
  ]);

  assert.deepEqual(parsePaging({ IsEnd: true, Totals: 2 }), {
    IsEnd: true,
    NextOffset: null,
    Totals: 2,
    IsComplete: true,
  });
  assert.deepEqual(
    parsePaging({ IsEnd: false, NextOffset: 20 }),
    {
      IsEnd: false,
      NextOffset: 20,
      Totals: null,
      IsComplete: true,
    },
  );
  assert.deepEqual(parsePaging({ IsEnd: false }), {
    IsEnd: false,
    NextOffset: null,
    Totals: null,
    IsComplete: false,
  });
  assert.deepEqual(parsePaging({ IsEnd: "false", NextOffset: "bad" }), {
    IsEnd: null,
    NextOffset: null,
    Totals: null,
    IsComplete: false,
  });

  assert.equal(questionDiscoveryLimitCode(0), "QUOTA_EXCEEDED");
  assert.equal(questionDiscoveryLimitCode(8), "RATE_LIMIT");
  assert.equal(questionDiscoveryLimitCode(null), "RATE_LIMIT");
  assert.equal(
    classifyDiscoveryHttpStatus({ httpStatus: 401, code: 20001 }),
    "AUTH_INVALID",
  );
  assert.equal(
    classifyDiscoveryHttpStatus({ httpStatus: 429, code: 30001 }),
    "RATE_LIMIT",
  );
  assert.equal(
    classifyDiscoveryHttpStatus({ httpStatus: 200, code: 10001 }),
    "INVALID_REQUEST",
  );
  assert.equal(
    classifyDiscoveryHttpStatus({ httpStatus: 502, code: null }),
    "UPSTREAM_ERROR",
  );
  assert.equal(classifyDiscoveryFetchError("TimeoutError"), "TIMEOUT");
  assert.equal(classifyDiscoveryFetchError("TypeError"), "NETWORK_ERROR");

  let now = 1_000;
  const cache = new TtlInflightCache(2, () => now);
  cache.set("a", "A", 100);
  cache.set("b", "B", 100);
  assert.equal(cache.get("a"), "A");
  cache.set("c", "C", 100);
  assert.equal(cache.get("b"), undefined);
  assert.equal(cache.get("a"), "A");
  assert.equal(cache.get("c"), "C");
  now = 1_050;
  assert.equal(cache.get("a"), "A");
  now = 1_101;
  assert.equal(cache.get("a"), undefined);

  let calls = 0;
  const inflightCache = new TtlInflightCache(5, () => now);
  const loader = () =>
    new Promise((resolve) => {
      calls += 1;
      setTimeout(() => resolve({ request: calls }), 20);
    });
  const [first, second] = await Promise.all([
    inflightCache.getOrLoad("same", 100, loader),
    inflightCache.getOrLoad("same", 100, loader),
  ]);
  assert.equal(calls, 1);
  assert.equal(first.value.request, 1);
  assert.equal(second.value.request, 1);
  assert.equal(first.cached, false);
  assert.equal(second.cached, true);
  const third = await inflightCache.getOrLoad("same", 100, loader);
  assert.equal(calls, 1);
  assert.equal(third.cached, true);

  let failureCalls = 0;
  const failureLoader = async () => {
    failureCalls += 1;
    throw new Error("mock failure");
  };
  await assert.rejects(() =>
    inflightCache.getOrLoad("failure", 100, failureLoader),
  );
  await assert.rejects(() =>
    inflightCache.getOrLoad("failure", 100, failureLoader),
  );
  assert.equal(failureCalls, 2, "失败结果不能被误缓存");

  console.log(
    JSON.stringify(
      {
        ok: true,
        fieldsPreserved: 18,
        recommendationFixtures: recommendations.length,
        answerFixtures: answers.length,
        cacheCoalescedCalls: calls,
        failedLoadsNotCached: failureCalls,
        paginationIncompleteCovered: true,
        errorClassificationCovered: true,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
