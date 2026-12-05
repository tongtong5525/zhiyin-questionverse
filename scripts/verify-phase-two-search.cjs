// eslint-disable-next-line @typescript-eslint/no-require-imports
const assert = require("node:assert/strict");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require("node:fs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require("node:path");

function makeItem({
  id,
  title = "机器学习是什么？",
  excerpt = "介绍机器学习的基础概念。",
  contentType = "知乎文章",
  rawType = "Article",
  url = `https://zhuanlan.zhihu.com/p/${id}`,
  voteUpCount = null,
  commentCount = null,
  authorityLevel = null,
  rankingScore = null,
  createTime = null,
  editTime = null,
}) {
  return {
    id,
    title,
    author: "测试作者",
    authorBadge: "",
    authorSignature: null,
    contentType,
    excerpt,
    excerptBasis: "ContentText",
    url,
    publishedAt:
      createTime === null
        ? "时间未知"
        : new Date(createTime * 1000).toISOString(),
    timeBasis: createTime === null ? null : "CreateTime",
    createTime,
    editTime,
    authorityLevel,
    rankingScore,
    voteUpCount,
    commentCount,
    raw: {
      Title: title,
      Headline: null,
      ContentType: rawType,
      ContentID: id,
      ContentText: excerpt,
      Url: url,
      VoteUpCount: voteUpCount,
      CommentCount: commentCount,
      AuthorName: "测试作者",
      AuthorSignature: null,
      AuthorAvatar: null,
      AuthorBadge: null,
      AuthorBadgeText: null,
      EditTime: editTime,
      CreateTime: createTime,
      AuthorityLevel:
        authorityLevel === null ? null : String(authorityLevel),
      RankingScore: rankingScore,
      CommentInfoList: null,
    },
  };
}

function sortedIds(rows) {
  return rows.map((row) => row.item.id).sort();
}

function expectedRows(analyzed, filters) {
  return analyzed.filter(
    (row) =>
      (filters.contentType === "all" ||
        row.contentKind === filters.contentType) &&
      (filters.domain === "all" ||
        row.domain.value === filters.domain) &&
      (filters.depth === "all" || row.depth.value === filters.depth),
  );
}

function assertNoDuplicates(rows, label) {
  assert.equal(
    new Set(rows.map((row) => row.item.id)).size,
    rows.length,
    `${label}: 输出不能重复`,
  );
  assert.equal(
    new Set(
      rows.map((row) =>
        row.item.raw.ContentID
          ? `content:${row.item.raw.ContentID}`
          : `url:${row.item.url}`,
      ),
    ).size,
    rows.length,
    `${label}: 输出内容键不能重复`,
  );
}

const domainProfiles = [
  {
    value: "technology",
    phrase: "机器学习",
    support: "神经网络",
    excerpt: "讨论编程与算法实现。",
  },
  {
    value: "education",
    phrase: "在线教育",
    support: "课堂",
    excerpt: "教师、学生和课程共同参与。",
  },
  {
    value: "culture",
    phrase: "文化",
    support: "历史",
    excerpt: "博物馆与民俗研究提供背景。",
  },
  {
    value: "society",
    phrase: "城市治理",
    support: "社会问题",
    excerpt: "公共政策与制度安排受到讨论。",
  },
  {
    value: "life",
    phrase: "生活习惯",
    support: "健康",
    excerpt: "家庭饮食和睡眠同样相关。",
  },
  {
    value: "art",
    phrase: "摄影",
    support: "审美",
    excerpt: "绘画与视觉艺术进入比较。",
  },
];

const depthProfiles = [
  {
    value: "beginner",
    title: "零基础入门",
    excerpt: "适合新手，从基础概念和通俗解释开始。",
  },
  {
    value: "intermediate",
    title: "系统学习路线",
    excerpt: "围绕实践案例、方法步骤和应用教程展开。",
  },
  {
    value: "advanced",
    title: "专业推导",
    excerpt: "包含公式、定理证明、实验与论文讨论。",
  },
];

const contentProfiles = [
  {
    key: "answer",
    contentType: "知乎回答",
    rawType: "Answer",
  },
  {
    key: "article",
    contentType: "知乎文章",
    rawType: "Article",
  },
  {
    key: "question",
    contentType: "知乎问题",
    rawType: "Question",
    url: (id) => `https://www.zhihu.com/question/${id}`,
  },
  {
    key: "unknown",
    contentType: "内容类型未知",
    rawType: "Unknown",
  },
];

async function main() {
  const search = await import("../lib/search-ranking.ts");
  const retrievedAt = "2026-11-25T00:00:00.000Z";

  const genericTitles = ["教育", "技术", "AI", "文化", "生活", "艺术"];
  for (const title of genericTitles) {
    const result = search.classifyDomain(
      makeItem({ id: `generic-${title}`, title, excerpt: "" }),
    );
    assert.equal(result.value, "uncategorized", `${title} 不能单独决定领域`);
    assert.ok(result.unclassifiedReason, `${title} 必须保留未分类原因`);
  }

  const singleSpecific = search.classifyDomain(
    makeItem({
      id: "single-specific",
      title: "机器学习",
      excerpt: "",
    }),
  );
  assert.equal(singleSpecific.value, "technology");

  const multiSignalEducation = search.classifyDomain(
    makeItem({
      id: "multi-education",
      title: "教育课堂",
      excerpt: "教师与学生共同参与课程。",
    }),
  );
  assert.equal(multiSignalEducation.value, "education");

  const conflict = search.classifyDomain(
    makeItem({
      id: "conflict",
      title: "机器学习与在线教育",
      excerpt: "比较两种主题。",
    }),
  );
  assert.equal(conflict.value, "uncategorized");
  assert.match(conflict.unclassifiedReason, /接近|无法稳定/);

  const emptyText = search.classifyDomain(
    makeItem({ id: "empty-text", title: "", excerpt: "" }),
  );
  assert.equal(emptyText.value, "uncategorized");
  assert.match(emptyText.unclassifiedReason, /没有|证据/);

  const singleOccurrence = search.classifyDomain(
    makeItem({
      id: "single-occurrence",
      title: "一般文章",
      excerpt: "正文只偶然出现一次技术，但这是很长的普通叙述。",
    }),
  );
  assert.equal(singleOccurrence.value, "uncategorized");

  const monotonicItems = [
    makeItem({
      id: "rank-low",
      rankingScore: 1,
      voteUpCount: 0,
      commentCount: 0,
      authorityLevel: 1,
      createTime: 1_700_000_000,
    }),
    makeItem({
      id: "rank-mid",
      rankingScore: 2,
      voteUpCount: 9,
      commentCount: 3,
      authorityLevel: 2,
      createTime: 1_710_000_000,
    }),
    makeItem({
      id: "rank-high",
      rankingScore: 3,
      voteUpCount: 99,
      commentCount: 30,
      authorityLevel: 4,
      createTime: 1_720_000_000,
    }),
  ];
  const monotonic = search.analyzeSearchItems(
    monotonicItems,
    retrievedAt,
  );
  assert.equal(monotonic[0].components.relevance, 0);
  assert.equal(monotonic[1].components.relevance, 0.5);
  assert.equal(monotonic[2].components.relevance, 1);
  assert.equal(monotonic[0].components.authority, 0);
  assert.equal(monotonic[1].components.authority, 1 / 3);
  assert.equal(monotonic[2].components.authority, 1);
  assert.ok(
    monotonic[0].components.voteUp < monotonic[1].components.voteUp,
  );
  assert.ok(
    monotonic[1].components.voteUp < monotonic[2].components.voteUp,
  );
  assert.ok(
    monotonic[0].components.freshness <
      monotonic[1].components.freshness,
  );
  assert.ok(
    monotonic[1].components.freshness <
      monotonic[2].components.freshness,
  );
  assert.equal(monotonic[0].compositeFieldCount, 5);
  assert.equal(monotonic[2].compositeCoverageTier, "complete");
  assert.ok(monotonic[2].qualityScore > monotonic[1].qualityScore);
  assert.ok(monotonic[1].qualityScore > monotonic[0].qualityScore);
  for (const row of monotonic) {
    for (const value of Object.values(row.components)) {
      assert.ok(value !== null && value >= 0 && value <= 1);
    }
  }

  const missingVsZero = search.analyzeSearchItems(
    [
      makeItem({ id: "missing-all" }),
      makeItem({
        id: "known-zero",
        voteUpCount: 0,
        commentCount: 0,
        authorityLevel: 1,
        rankingScore: 1,
        createTime: 1_700_000_000,
      }),
    ],
    retrievedAt,
  );
  assert.deepEqual(missingVsZero[0].components, {
    relevance: null,
    voteUp: null,
    comments: null,
    authority: null,
    freshness: null,
  });
  assert.equal(missingVsZero[0].qualityScore, null);
  assert.equal(missingVsZero[0].compositeCoverage, 0);
  assert.equal(missingVsZero[0].compositeFieldCount, 0);
  assert.equal(missingVsZero[0].compositeCoverageTier, "sparse");
  assert.equal(missingVsZero[1].components.relevance, 1);
  assert.equal(missingVsZero[1].components.voteUp, 0);
  assert.equal(missingVsZero[1].components.comments, 0);
  assert.equal(missingVsZero[1].components.authority, 0);
  assert.ok(
    missingVsZero[1].components.freshness > 0 &&
      missingVsZero[1].components.freshness < 0.1,
  );
  assert.ok(
    missingVsZero[1].qualityScore > 0.55 &&
      missingVsZero[1].qualityScore < 0.56,
  );
  assert.equal(missingVsZero[1].compositeCoverage, 1);
  assert.equal(missingVsZero[1].compositeFieldCount, 5);
  assert.notDeepEqual(
    missingVsZero[0].components,
    missingVsZero[1].components,
    "缺失值不能与真实 0 混淆",
  );
  for (const sort of ["votes", "latest", "relevance"]) {
    assert.deepEqual(
      search
        .filterAndSortSearchItems(missingVsZero, {
          ...search.DEFAULT_SEARCH_FILTERS,
          sort,
        })
        .map((row) => row.item.id),
      ["known-zero", "missing-all"],
    );
  }

  const sparseHigh = makeItem({
    id: "sparse-high",
    title: "机器学习重点",
    excerpt: "只提供一个排序分。",
    rankingScore: 99,
  });
  const completeModerate = makeItem({
    id: "complete-moderate",
    title: "在线教育课堂",
    excerpt: "教师、学生和课程提供完整上下文。",
    rankingScore: 1,
    voteUpCount: 2,
    commentCount: 0,
    authorityLevel: 2,
    createTime: 1_700_000_000,
  });
  const coverageSort = search.analyzeSearchItems(
    [sparseHigh, completeModerate],
    retrievedAt,
  );
  const sparse = coverageSort.find((row) => row.item.id === "sparse-high");
  const complete = coverageSort.find(
    (row) => row.item.id === "complete-moderate",
  );
  assert.equal(sparse.compositeFieldCount, 1);
  assert.equal(sparse.compositeCoverageTier, "partial");
  assert.equal(complete.compositeFieldCount, 5);
  assert.equal(complete.compositeCoverageTier, "complete");
  assert.deepEqual(
    search
      .filterAndSortSearchItems(coverageSort, {
        ...search.DEFAULT_SEARCH_FILTERS,
        sort: "composite",
      })
      .map((row) => row.item.id),
    ["complete-moderate", "sparse-high"],
    "单 RankingScore 的高分不能无条件压过字段更完整的内容",
  );

  const tied = search.analyzeSearchItems(
    [
      makeItem({
        id: "tie-a",
        rankingScore: 2,
        voteUpCount: 1,
        createTime: 1_700_000_000,
      }),
      makeItem({
        id: "tie-b",
        rankingScore: 2,
        voteUpCount: 1,
        createTime: 1_700_000_000,
      }),
    ],
    retrievedAt,
  );
  for (const sort of ["composite", "votes", "latest", "relevance"]) {
    assert.deepEqual(
      search
        .filterAndSortSearchItems(tied, {
          ...search.DEFAULT_SEARCH_FILTERS,
          sort,
        })
        .map((row) => row.item.id),
      ["tie-a", "tie-b"],
    );
  }

  const orderingItems = [
    makeItem({
      id: "relevance",
      rankingScore: 5,
      voteUpCount: 1,
      commentCount: 0,
      authorityLevel: 1,
      createTime: 1_690_000_000,
    }),
    makeItem({
      id: "votes",
      rankingScore: 2,
      voteUpCount: 100,
      commentCount: 1,
      authorityLevel: 2,
      createTime: 1_710_000_000,
    }),
    makeItem({
      id: "latest",
      rankingScore: 3,
      voteUpCount: 10,
      commentCount: 3,
      authorityLevel: 3,
      createTime: 1_720_000_000,
    }),
  ];
  const ordered = search.analyzeSearchItems(orderingItems, retrievedAt);
  assert.deepEqual(
    search
      .filterAndSortSearchItems(ordered, {
        ...search.DEFAULT_SEARCH_FILTERS,
        sort: "votes",
      })
      .map((row) => row.item.id),
    ["votes", "latest", "relevance"],
  );
  assert.deepEqual(
    search
      .filterAndSortSearchItems(ordered, {
        ...search.DEFAULT_SEARCH_FILTERS,
        sort: "latest",
      })
      .map((row) => row.item.id),
    ["latest", "votes", "relevance"],
  );
  assert.deepEqual(
    search
      .filterAndSortSearchItems(ordered, {
        ...search.DEFAULT_SEARCH_FILTERS,
        sort: "relevance",
      })
      .map((row) => row.item.id),
    ["relevance", "latest", "votes"],
  );
  const compositeOrder = search.filterAndSortSearchItems(ordered, {
    ...search.DEFAULT_SEARCH_FILTERS,
    sort: "composite",
  });
  for (let index = 1; index < compositeOrder.length; index += 1) {
    assert.ok(
      compositeOrder[index - 1].compositeCoverage >=
        compositeOrder[index].compositeCoverage,
    );
  }

  const matrix = [];
  for (const domain of domainProfiles) {
    for (const depth of depthProfiles) {
      for (const content of contentProfiles) {
        const id = `${domain.value}-${depth.value}-${content.key}`;
        const itemUrl = content.url
          ? content.url(id)
          : `https://zhuanlan.zhihu.com/p/${id}`;
        matrix.push(
          makeItem({
            id,
            title: `${domain.phrase}${domain.support}·${depth.title}`,
            excerpt: `${domain.excerpt} ${depth.excerpt}`,
            contentType: content.contentType,
            rawType: content.rawType,
            url: itemUrl,
            rankingScore: 1 + (matrix.length % 12) * 0.4,
            voteUpCount: matrix.length % 7 === 0 ? 0 : matrix.length * 3,
            commentCount: matrix.length % 5 === 0 ? 0 : matrix.length % 4,
            authorityLevel: 1 + (matrix.length % 4),
            createTime: 1_690_000_000 + matrix.length * 86_400,
          }),
        );
      }
    }
  }

  const extras = [
    makeItem({
      id: "unknown-fields",
      title: "机器学习缺失字段",
      excerpt: "神经网络与算法提供上下文。",
      contentType: "知乎回答",
      rawType: "Answer",
    }),
    makeItem({
      id: "real-zeros",
      title: "生活习惯与健康",
      excerpt: "家庭饮食和睡眠。",
      contentType: "知乎文章",
      rawType: "Article",
      rankingScore: 1,
      voteUpCount: 0,
      commentCount: 0,
      authorityLevel: 1,
      createTime: 1_700_000_000,
    }),
    makeItem({
      id: "empty-content",
      title: "",
      excerpt: "",
      contentType: "内容类型未知",
      rawType: "Unknown",
    }),
    makeItem({
      id: "domain-conflict",
      title: "机器学习与在线教育",
      excerpt: "比较两种主题。",
      contentType: "知乎回答",
      rawType: "Answer",
      rankingScore: 2,
      voteUpCount: 1,
      commentCount: 1,
      authorityLevel: 2,
      createTime: 1_700_000_000,
    }),
  ];
  const crossFixture = [
    ...matrix,
    ...extras,
    {
      ...matrix[0],
      url: `${matrix[0].url}?copy=1`,
    },
  ];
  const crossBefore = JSON.stringify(crossFixture);
  const analyzedCross = search.analyzeSearchItems(
    crossFixture,
    retrievedAt,
  );
  assert.equal(analyzedCross.length, matrix.length + extras.length);
  assertNoDuplicates(analyzedCross, "交叉夹具");

  for (const domain of domainProfiles) {
    for (const depth of depthProfiles) {
      const pair = analyzedCross.filter(
        (row) =>
          row.domain.value === domain.value &&
          row.depth.value === depth.value,
      );
      assert.ok(
        pair.length >= 4,
        `${domain.value}/${depth.value} 应有回答、文章、问题和未知类型夹具`,
      );
      for (const contentKind of [
        "answer",
        "article",
        "question",
        "unknown",
      ]) {
        assert.ok(
          pair.some((row) => row.contentKind === contentKind),
          `${domain.value}/${depth.value}/${contentKind} 应非空`,
        );
      }
    }
  }

  let combinations = 0;
  let nonEmptyCombinations = 0;
  const resultSignatures = new Set();
  const orderSignatures = new Set();
  for (const contentType of search.CONTENT_TYPE_OPTIONS) {
    for (const domain of search.DOMAIN_OPTIONS) {
      for (const depth of search.DEPTH_OPTIONS) {
        for (const sort of search.SEARCH_SORT_OPTIONS) {
          combinations += 1;
          const filters = {
            contentType: contentType.value,
            domain: domain.value,
            depth: depth.value,
            sort: sort.value,
          };
          const result = search.buildSearchResults(
            crossFixture,
            filters,
            retrievedAt,
          );
          const expected = expectedRows(analyzedCross, filters);
          assert.equal(
            result.filtered.length,
            expected.length,
            `${JSON.stringify(filters)} 精确交集数量`,
          );
          assert.deepEqual(
            sortedIds(result.filtered),
            sortedIds(expected),
            `${JSON.stringify(filters)} 精确交集 ID`,
          );
          assertNoDuplicates(result.filtered, JSON.stringify(filters));
          for (const row of result.filtered) {
            if (contentType.value !== "all") {
              assert.equal(row.contentKind, contentType.value);
            }
            if (domain.value !== "all") {
              assert.equal(row.domain.value, domain.value);
            }
            if (depth.value !== "all") {
              assert.equal(row.depth.value, depth.value);
            }
          }
          if (result.filtered.length > 0) nonEmptyCombinations += 1;
          resultSignatures.add(sortedIds(result.filtered).join("|"));
          orderSignatures.add(
            result.filtered.map((row) => row.item.id).join("|"),
          );
          assert.equal(JSON.stringify(crossFixture), crossBefore);
        }
      }
    }
  }
  const guaranteedAiEmptyCombinations =
    search.DOMAIN_OPTIONS.length *
    search.DEPTH_OPTIONS.length *
    search.SEARCH_SORT_OPTIONS.length;
  assert.ok(
    nonEmptyCombinations >=
      Math.ceil(
        (combinations - guaranteedAiEmptyCombinations) * 0.75,
      ),
    `非空组合不足：${nonEmptyCombinations}/${combinations}`,
  );
  assert.ok(resultSignatures.size >= 100);
  assert.ok(orderSignatures.size >= resultSignatures.size);
  assert.equal(
    search.buildSearchResults(
      crossFixture,
      {
        ...search.DEFAULT_SEARCH_FILTERS,
        contentType: "ai-interpretation",
      },
      retrievedAt,
    ).filtered.length,
    0,
  );

  const contentTypeItems = [
    makeItem({ id: "answer", contentType: "知乎回答", rawType: "Answer" }),
    makeItem({ id: "article", contentType: "知乎文章", rawType: "Article" }),
    makeItem({ id: "question", contentType: "知乎问题", rawType: "Question" }),
    makeItem({
      id: "unknown-kind",
      contentType: "内容类型未知",
      rawType: "Unknown",
    }),
  ];
  assert.deepEqual(
    search
      .analyzeSearchItems(contentTypeItems, retrievedAt)
      .map((row) => row.contentKind),
    ["answer", "article", "question", "unknown"],
  );

  const duplicateId = makeItem({
    id: "duplicate",
    url: "https://www.zhihu.com/answer/1?utm_source=one",
  });
  const duplicateUrlWithoutId = makeItem({
    id: "second-url-item",
    url: "https://zhuanlan.zhihu.com/p/123?utm_medium=two",
  });
  duplicateUrlWithoutId.raw.ContentID = null;
  const sameUrlWithoutId = makeItem({
    id: "third-url-item",
    url: "https://zhuanlan.zhihu.com/p/123?utm_medium=three#comments",
  });
  sameUrlWithoutId.raw.ContentID = null;
  assert.equal(
    search.deduplicateSearchItems([
      duplicateId,
      { ...duplicateId, url: `${duplicateId.url}&copy=1` },
      duplicateUrlWithoutId,
      sameUrlWithoutId,
    ]).length,
    2,
  );

  const cachePath = path.join(
    process.cwd(),
    ".cache",
    "questionverse",
    "zhihu-search-cache.json",
  );
  const cache = JSON.parse(fs.readFileSync(cachePath, "utf8"));
  const entry = Object.values(cache.entries).find(
    (candidate) => candidate.value.query === "机器学习",
  );
  assert.ok(entry, "必须使用已有“机器学习”真实缓存验收");
  const realItems = entry.value.items;
  const originalOrder = realItems.map((item) => item.id);
  const realAnalysis = search.analyzeSearchItems(
    realItems,
    entry.value.retrievedAt,
  );
  assert.equal(realAnalysis.length, 10);
  assert.equal(
    realAnalysis.filter((row) => row.domain.value === "technology").length,
    10,
  );
  assert.equal(
    realItems.filter(
      (item) =>
        item.rankingScore !== item.raw.RankingScore ||
        item.voteUpCount !== item.raw.VoteUpCount ||
        item.commentCount !== item.raw.CommentCount,
    ).length,
    0,
  );
  assert.deepEqual(realItems.map((item) => item.id), originalOrder);
  const realBuild = search.buildSearchResults(
    realItems,
    search.DEFAULT_SEARCH_FILTERS,
    entry.value.retrievedAt,
  );
  assert.equal(realBuild.filtered.length, 10);
  const coverageTierRank = {
    sparse: 0,
    partial: 1,
    substantial: 2,
    complete: 3,
  };
  for (let index = 1; index < realBuild.filtered.length; index += 1) {
    assert.ok(
      coverageTierRank[
        realBuild.filtered[index - 1].compositeCoverageTier
      ] >=
        coverageTierRank[
          realBuild.filtered[index].compositeCoverageTier
        ],
    );
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        classification: {
          genericSingleWords: genericTitles,
          singleSpecificPhrase: singleSpecific.value,
          multiSignal: multiSignalEducation.value,
          conflict: conflict.value,
          emptyText: emptyText.value,
        },
        compositeSorting: {
          missingVsZero: {
            missingFields: missingVsZero[0].compositeFieldCount,
            zeroFields: missingVsZero[1].compositeFieldCount,
            missingQuality: missingVsZero[0].qualityScore,
            zeroQuality: missingVsZero[1].qualityScore,
          },
          completeBeforeSparseHigh: coverageSort
            .slice()
            .sort((left, right) =>
              search.compareAnalyzedSearchItems(left, right, "composite"),
            )
            .map((row) => row.item.id),
        },
        crossFixture: {
          uniqueItems: analyzedCross.length,
          rawInputItems: crossFixture.length,
          domains: domainProfiles.length,
          depths: depthProfiles.length,
          contentKinds: [
            "answer",
            "article",
            "question",
            "unknown",
          ],
          combinations,
          nonEmptyCombinations,
          distinctResultSets: resultSignatures.size,
          distinctOrderedResults: orderSignatures.size,
        },
        realCache: {
          query: entry.value.query,
          itemCount: realAnalysis.length,
          domainCounts: Object.fromEntries(
            Object.entries(
              realAnalysis.reduce((counts, row) => {
                counts[row.domain.value] =
                  (counts[row.domain.value] ?? 0) + 1;
                return counts;
              }, {}),
            ),
          ),
          depthCounts: Object.fromEntries(
            Object.entries(
              realAnalysis.reduce((counts, row) => {
                counts[row.depth.value] =
                  (counts[row.depth.value] ?? 0) + 1;
                return counts;
              }, {}),
            ),
          ),
          compositeOrder: realBuild.filtered.map((row) => ({
            title: row.item.title,
            coverage: row.compositeCoverage,
            fields: row.compositeFieldCount,
            qualityScore: row.qualityScore,
          })),
        },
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
