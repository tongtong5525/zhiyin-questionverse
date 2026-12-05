/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const chromePaths = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);
const chromePath = chromePaths.find((candidate) => fs.existsSync(candidate));
assert.ok(chromePath, "未找到可用于验收的 Chrome 或 Edge");

const baseUrl =
  process.env.QUESTIONVERSE_TEST_BASE || "http://127.0.0.1:3016";
const questionId = "00040f81-cab7-4366-b2cc-ce68120c7f5e";
const query = "机器学习";
const pageUrl = `${baseUrl}/explore?q=${encodeURIComponent(query)}&questionId=${questionId}`;
const port = 9343;
const profile = fs.mkdtempSync(
  os.tmpdir() + path.sep + "questionverse-phase-three-",
);
const browser = spawn(
  chromePath,
  [
    "--headless=new",
    "--no-first-run",
    "--no-default-browser-check",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true },
);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getTarget() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === "page");
      if (page?.webSocketDebuggerUrl) return page;
    } catch {
      // Chrome starts the debugging endpoint asynchronously.
    }
    await sleep(250);
  }
  throw new Error("浏览器调试端口没有就绪");
}

function originalOnlyPayload(payload, expansionStatus) {
  const items = payload.items.filter(
    (item) => item.retrievalOrigin !== "expansion",
  );
  return {
    ...payload,
    items,
    meta: {
      ...payload.meta,
      count: items.length,
      cached: true,
      knowledge: {
        ...payload.meta.knowledge,
        expansion: {
          ...payload.meta.knowledge.expansion,
          status: expansionStatus,
          attemptedCalls: 2,
          message:
            expansionStatus === "empty_results"
              ? "扩展查询没有返回可展示内容，原查询结果已完整保留。"
              : "扩展查询失败（TIMEOUT）：页面验收模拟扩展超时；原查询结果已完整保留。",
          ...(expansionStatus === "failed"
            ? { errorCode: "TIMEOUT" }
            : {}),
        },
        sources: {
          ...payload.meta.knowledge.sources,
          expansionReturned: 0,
          expansionAdded: 0,
          mergedUnique: items.length,
          expansionCached: null,
        },
        categories: {
          direct: items.length,
          extension: 0,
          application: 0,
          case: 0,
        },
      },
    },
  };
}

async function main() {
  const target = await getTarget();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  const waiters = new Map();
  const runtimeErrors = [];
  const consoleErrors = [];
  let commandId = 0;
  let searchCalls = 0;
  let recommendationCalls = 0;
  let answerCalls = 0;
  let searchVariant = "real";
  let cachedCombined = null;
  let searchPayload = null;

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++commandId;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });

  socket.onmessage = (message) => {
    const payload = JSON.parse(message.data);
    if (payload.id) {
      const entry = pending.get(payload.id);
      if (!entry) return;
      pending.delete(payload.id);
      if (payload.error) entry.reject(new Error(payload.error.message));
      else entry.resolve(payload.result);
      return;
    }

    if (payload.method === "Runtime.exceptionThrown") {
      runtimeErrors.push(
        payload.params.exceptionDetails?.exception?.description ??
          payload.params.exceptionDetails?.text ??
          "unknown runtime exception",
      );
    }

    if (payload.method === "Runtime.consoleAPICalled") {
      if (payload.params.type === "error") {
        consoleErrors.push(
          payload.params.args
            .map((arg) => arg.value ?? arg.description ?? "")
            .join(" "),
        );
      }
    }

    if (payload.method === "Fetch.requestPaused") {
      const requestUrl = new URL(payload.params.request.url);
      const requestId = payload.params.requestId;
      const respond = (status, body) =>
        send("Fetch.fulfillRequest", {
          requestId,
          responseCode: status,
          responseHeaders: [
            { name: "Content-Type", value: "application/json; charset=utf-8" },
            { name: "Cache-Control", value: "no-store" },
          ],
          body: Buffer.from(JSON.stringify(body), "utf8").toString("base64"),
        });

      if (requestUrl.pathname === "/api/search") {
        searchCalls += 1;
        if (searchVariant === "real") {
          void send("Fetch.continueRequest", { requestId });
          return;
        }
        if (searchVariant === "expansion-failed") {
          void respond(
            200,
            originalOnlyPayload(cachedCombined, "failed"),
          );
          return;
        }
        if (searchVariant === "expansion-empty") {
          void respond(
            200,
            originalOnlyPayload(cachedCombined, "empty_results"),
          );
          return;
        }
        if (searchVariant === "search-timeout") {
          void respond(504, {
            ok: false,
            query,
            error: {
              code: "TIMEOUT",
              message: "页面验收模拟：原始检索请求超时。",
              requestId: "phase-three-timeout",
            },
          });
          return;
        }
        if (searchVariant === "search-empty") {
          void respond(404, {
            ok: false,
            query,
            error: {
              code: "EMPTY_RESULTS",
              message: "页面验收模拟：没有可展示的知乎内容。",
              requestId: "phase-three-empty",
            },
          });
          return;
        }
      }

      if (
        requestUrl.pathname ===
        "/api/zhihu/question-discovery/recommendations"
      ) {
        recommendationCalls += 1;
        void respond(200, {
          ok: true,
          query,
          retrievedAt: "2026-11-25T08:00:00.000Z",
          quotaGroup: "question_discovery",
          items: [
            {
              Title: "如何系统学习机器学习？",
              Url: "https://www.zhihu.com/question/266291909",
            },
            {
              Title: "机器学习可以自学吗？",
              Url: "https://www.zhihu.com/question/7859966761",
            },
            {
              Title: "自学机器学习的路线是什么呢？",
              Url: "https://www.zhihu.com/question/1928284479711056225",
            },
            {
              Title: "如何才能做到对机器学习知其然知其所以然？",
              Url: "https://www.zhihu.com/question/8601210295",
            },
            {
              Title: "机器学习有哪些经典算法？",
              Url: "https://www.zhihu.com/question/1933946436787074339",
            },
          ],
          meta: { count: 5, cached: false, provider: "zhihu" },
        });
        return;
      }

      if (
        requestUrl.pathname ===
        "/api/zhihu/question-discovery/answers"
      ) {
        answerCalls += 1;
        void respond(200, {
          ok: true,
          questionUrl: requestUrl.searchParams.get("questionUrl"),
          retrievedAt: "2026-11-25T08:00:01.000Z",
          quotaGroup: "question_discovery",
          items: [],
          paging: {
            IsEnd: true,
            NextOffset: null,
            Totals: 0,
            IsComplete: true,
          },
          meta: { count: 0, cached: false, provider: "zhihu" },
        });
        return;
      }

      void send("Fetch.continueRequest", { requestId });
    }

    waiters.get(payload.method)?.(payload.params);
  };

  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error("无法连接浏览器调试会话"));
  });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Fetch.enable", {
    patterns: [
      {
        urlPattern: `${new URL(baseUrl).origin}/api/search*`,
        requestStage: "Request",
      },
      {
        urlPattern: `${new URL(baseUrl).origin}/api/zhihu/question-discovery/*`,
        requestStage: "Request",
      },
    ],
  });

  async function evaluate(expression) {
    const result = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.text);
    }
    return result.result.value;
  }

  async function navigate(url) {
    const loaded = new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("页面加载超时")),
        30_000,
      );
      waiters.set("Page.loadEventFired", () => {
        clearTimeout(timer);
        resolve();
      });
    });
    await send("Page.navigate", { url });
    await loaded;
    await sleep(450);
  }

  async function waitFor(expression, timeoutMs = 20_000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (await evaluate(expression)) return;
      await sleep(120);
    }
    const bodyText = await evaluate(
      `document.body?.innerText?.slice(0, 10000) ?? ""`,
    );
    throw new Error(
      `等待条件超时: ${expression}\n${bodyText}\n${runtimeErrors.join("\n")}`,
    );
  }

  async function clickByText(selector, text) {
    const clicked = await evaluate(`(() => {
      const target = [...document.querySelectorAll(${JSON.stringify(
        selector,
      )})].find((node) => node.textContent.includes(${JSON.stringify(text)}));
      if (!target) return false;
      target.click();
      return true;
    })()`);
    assert.equal(clicked, true, `找不到按钮: ${text}`);
    await sleep(250);
  }

  async function setSelect(name, value) {
    assert.equal(
      await evaluate(`(() => {
        const select = document.querySelector('select[name="${name}"]');
        if (!select) return false;
        select.value = ${JSON.stringify(value)};
        select.dispatchEvent(new Event("change", { bubbles: true }));
        return select.value;
      })()`),
      value,
    );
    await sleep(220);
  }

  async function screenshot(fileName) {
    const image = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    const output = path.join(process.cwd(), "shots", fileName);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, Buffer.from(image.data, "base64"));
    return output;
  }

  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate(pageUrl);
  await waitFor(
    `document.querySelectorAll(".live-source-card").length === 20`,
  );

  searchPayload = await evaluate(
    `fetch(${JSON.stringify(
      `/api/search?q=${encodeURIComponent(query)}&expand=1`,
    )}, { cache: "no-store" }).then((response) => response.json())`,
  );
  assert.equal(searchPayload.ok, true);
  assert.equal(searchPayload.meta.knowledge.expansion.status, "completed");
  assert.equal(
    searchPayload.meta.knowledge.expansion.attemptedCalls,
    2,
  );
  cachedCombined = searchPayload;

  const initial = await evaluate(`(() => {
    const cards = [...document.querySelectorAll(".live-source-card")];
    const groups = Object.fromEntries(
      [...document.querySelectorAll(".live-knowledge-category")]
        .map((group) => [
          group.dataset.knowledgeCategory,
          group.querySelectorAll(".live-source-card").length,
        ]),
    );
    const urls = cards.map((card) => card.querySelector(".live-source-footer a")
      ?.getAttribute("href")).filter(Boolean);
    return {
      queryValue: document.querySelector("#live-search-input")?.value,
      count: cards.length,
      uniqueUrls: new Set(urls).size,
      groups,
      categoryTags: cards.map(
        (card) => card.dataset.knowledgeCategory,
      ),
      knowledgeText: document.querySelector(".live-knowledge-understanding")
        ?.innerText ?? "",
      filterText: document.querySelector(".live-search-filters")?.innerText ?? "",
      bodyText: document.body.innerText,
      applicationEmptyText: document.querySelector(
        '[data-knowledge-category="application"] .live-knowledge-category-empty',
      )?.textContent.replace(/\\s+/g, " ").trim(),
      originalOrder: [...document.querySelectorAll(
        '[data-knowledge-category="direct"] .live-source-card h3',
      )].map((node) => node.textContent.trim()),
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  })()`);
  assert.equal(initial.queryValue, query);
  assert.equal(initial.count, 20);
  assert.equal(initial.uniqueUrls, 20);
  assert.deepEqual(initial.groups, {
    direct: 10,
    extension: 9,
    application: 0,
    case: 1,
  });
  assert.equal(
    initial.categoryTags.filter(Boolean).length,
    20,
    "每条内容必须有且仅有一个主分类",
  );
  assert.match(initial.knowledgeText, /词义展开与探索意图/);
  assert.match(initial.knowledgeText, /不是知乎官方字段/);
  assert.match(initial.knowledgeText, /2\/2 次关键词检索/);
  assert.match(initial.knowledgeText, /本轮唯一扩展词：监督学习 特征工程 决策树 基础概念/);
  assert.match(initial.filterText, /直接匹配/);
  assert.match(initial.filterText, /知识延伸/);
  assert.match(initial.filterText, /实际应用/);
  assert.match(initial.filterText, /案例探索/);
  assert.match(initial.bodyText, /AI 知识解读/);
  assert.match(initial.bodyText, /独立展示/);
  assert.match(initial.applicationEmptyText, /没有足够资料，未强行补位/);
  assert.ok(initial.overflow <= 1);

  const searchCallsBeforeOriginalToggle = searchCalls;
  await clickByText(".live-knowledge-toggle", "仅查看原词结果");
  await waitFor(
    `document.querySelectorAll(".live-source-card").length === 10`,
  );
  const originalOnly = await evaluate(`(() => ({
    count: document.querySelectorAll(".live-source-card").length,
    origins: [...document.querySelectorAll(".live-source-card")]
      .map((card) => card.dataset.knowledgeCategory),
    status: document.querySelector(".live-knowledge-expansion").innerText,
    queryValue: document.querySelector("#live-search-input")?.value,
  }))()`);
  assert.equal(originalOnly.count, 10);
  assert.ok(originalOnly.origins.every((value) => value === "direct"));
  assert.match(originalOnly.status, /当前仅显示原词结果 10 条/);
  assert.equal(originalOnly.queryValue, query);
  assert.equal(
    searchCalls,
    searchCallsBeforeOriginalToggle,
    "仅查看原词结果不能发起新搜索",
  );

  await clickByText(".live-knowledge-toggle", "恢复扩展结果");
  await waitFor(
    `document.querySelectorAll(".live-source-card").length === 20`,
  );

  await setSelect("sort", "votes");
  await setSelect("contentType", "article");
  await setSelect("domain", "technology");
  await clickByText(
    ".live-knowledge-category-filter button",
    "知识延伸",
  );
  await sleep(300);
  const combinedFilter = await evaluate(`(() => {
    const cards = [...document.querySelectorAll(".live-source-card")];
    const votes = cards.map((card) => {
      const text = [...card.querySelectorAll(".live-source-footer span")]
        .map((node) => node.textContent.trim())
        .find((value) => value.includes("赞同"));
      return text ? Number(text.match(/\\d+/)?.[0] ?? 0) : null;
    });
    return {
      count: cards.length,
      allExtension: cards.every(
        (card) => card.dataset.knowledgeCategory === "extension",
      ),
      allArticles: cards.every(
        (card) => card.dataset.contentType === "article",
      ),
      allTechnology: cards.every(
        (card) => card.dataset.domain === "technology",
      ),
      votes,
      descending: votes.every(
        (value, index) => index === 0 || value <= votes[index - 1],
      ),
      activeCategory: document.querySelector(
        ".live-knowledge-category-filter .is-active",
      )?.textContent.replace(/\\s+/g, " ").trim(),
    };
  })()`);
  assert.ok(combinedFilter.count > 0);
  assert.equal(combinedFilter.allExtension, true);
  assert.equal(combinedFilter.allArticles, true);
  assert.equal(combinedFilter.allTechnology, true);
  assert.equal(combinedFilter.descending, true);
  assert.match(combinedFilter.activeCategory, /知识延伸/);

  await setSelect("contentType", "answer");
  await waitFor(`document.querySelector(".live-filter-empty") !== null`);
  assert.equal(
    await evaluate(`document.querySelectorAll(".live-source-card").length`),
    0,
  );
  await clickByText(".live-filter-empty button", "清除筛选并查看全部结果");
  await waitFor(
    `document.querySelectorAll(".live-source-card").length === 20`,
  );

  await clickByText(".live-related-discovery button", "查找相关问题");
  await waitFor(
    `document.querySelectorAll(".live-related-question").length === 5`,
  );
  assert.equal(recommendationCalls, 1);
  assert.equal(
    await evaluate(`document.querySelectorAll(".live-source-card").length`),
    20,
    "问题推荐不能改变普通内容数量",
  );
  await clickByText(".live-related-question button", "按需查看回答摘要");
  await waitFor(
    `document.querySelector(".live-answer-empty") !== null`,
  );
  assert.equal(answerCalls, 1);
  assert.equal(
    await evaluate(`document.querySelectorAll(".live-source-card").length`),
    20,
    "回答摘要不能进入普通内容分类与计数",
  );

  await evaluate(
    `(() => {
      const section = document.querySelector(".live-knowledge-understanding");
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, section.getBoundingClientRect().top + scrollY - 72);
    })()`,
  );
  await sleep(350);
  const desktopShot = await screenshot("phase-three-search-1440.png");
  const desktopLayout = await evaluate(`(() => {
    const panel = document.querySelector(".live-knowledge-understanding");
    const rect = panel.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      width: rect.width,
      overflow: document.documentElement.scrollWidth - innerWidth,
      relationOverflow: panel.scrollWidth - panel.clientWidth,
    };
  })()`);
  assert.ok(desktopLayout.left >= 0);
  assert.ok(desktopLayout.right <= 1441);
  assert.ok(desktopLayout.overflow <= 1);
  assert.ok(desktopLayout.relationOverflow <= 1);

  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await sleep(350);
  await evaluate(
    `(() => {
      const section = document.querySelector(".live-knowledge-understanding");
      window.scrollTo(0, section.getBoundingClientRect().top + scrollY - 72);
    })()`,
  );
  await sleep(350);
  const mobileLayout = await evaluate(`(() => {
    const panel = document.querySelector(".live-knowledge-understanding");
    const rect = panel.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      width: rect.width,
      overflow: document.documentElement.scrollWidth - innerWidth,
      summaryColumns: getComputedStyle(
        panel.querySelector(".live-knowledge-summary"),
      ).gridTemplateColumns,
      cardOverflow: [...document.querySelectorAll(".live-source-card")]
        .map((card) => card.scrollWidth - card.clientWidth),
      categoryFilterContained:
        panel.parentElement.scrollWidth <= panel.parentElement.clientWidth + 1,
    };
  })()`);
  assert.ok(mobileLayout.left >= 0);
  assert.ok(mobileLayout.right <= 391);
  assert.ok(mobileLayout.overflow <= 1);
  assert.equal(mobileLayout.summaryColumns.split(" ").length, 1);
  assert.ok(mobileLayout.cardOverflow.every((value) => value <= 1));
  const mobileShot = await screenshot("phase-three-search-390.png");

  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  searchVariant = "expansion-failed";
  await navigate(pageUrl);
  await waitFor(
    `document.querySelectorAll(".live-source-card").length === 10`,
  );
  const failedExpansion = await evaluate(`(() => ({
    text: document.querySelector(".live-knowledge-expansion").innerText,
    status: document.querySelector(".live-knowledge-expansion").className,
    categories: Object.fromEntries(
      [...document.querySelectorAll(".live-knowledge-category")]
        .map((group) => [
          group.dataset.knowledgeCategory,
          group.querySelectorAll(".live-source-card").length,
        ]),
    ),
    toggleCount: document.querySelectorAll(".live-knowledge-toggle").length,
  }))()`);
  assert.match(failedExpansion.text, /TIMEOUT/);
  assert.match(failedExpansion.text, /原查询结果已完整保留/);
  assert.match(failedExpansion.text, /扩展未新增内容/);
  assert.match(failedExpansion.status, /is-failed/);
  assert.deepEqual(failedExpansion.categories, {
    direct: 10,
    extension: 0,
    application: 0,
    case: 0,
  });
  assert.equal(failedExpansion.toggleCount, 0);

  searchVariant = "expansion-empty";
  await navigate(pageUrl);
  await waitFor(
    `document.querySelectorAll(".live-source-card").length === 10`,
  );
  const emptyExpansion = await evaluate(`(() => ({
    text: document.querySelector(".live-knowledge-expansion").innerText,
    status: document.querySelector(".live-knowledge-expansion").className,
    count: document.querySelectorAll(".live-source-card").length,
  }))()`);
  assert.match(emptyExpansion.text, /没有返回可展示内容/);
  assert.match(emptyExpansion.text, /原查询结果已完整保留/);
  assert.match(emptyExpansion.text, /扩展未新增内容/);
  assert.match(emptyExpansion.status, /is-empty_results/);
  assert.equal(emptyExpansion.count, 10);

  searchVariant = "search-timeout";
  await navigate(pageUrl);
  await waitFor(`document.querySelector(".live-search-error") !== null`);
  const timeoutState = await evaluate(
    `document.querySelector(".live-search-error").innerText`,
  );
  assert.match(timeoutState, /TIMEOUT/);
  assert.match(timeoutState, /原始检索请求超时/);

  searchVariant = "search-empty";
  await navigate(pageUrl);
  await waitFor(
    `document.querySelector(".live-search-no-results") !== null`,
  );
  const emptyState = await evaluate(
    `document.querySelector(".live-search-no-results").innerText`,
  );
  assert.match(emptyState, /EMPTY_RESULTS/);
  assert.match(emptyState, /不是网络失败、限流或额度耗尽/);
  assert.doesNotMatch(emptyState, /SEARCH COULD NOT FINISH/);
  assert.match(emptyState, /没有可展示的知乎内容/);

  assert.deepEqual(runtimeErrors, []);
  assert.deepEqual(consoleErrors, []);

  console.log(
    JSON.stringify(
      {
        result: "phase three browser checks passed",
        query,
        questionId,
        sourceItems: initial.count,
        categoryCounts: initial.groups,
        applicationEmptyText: initial.applicationEmptyText,
        knowledge: {
          matchedConcept: searchPayload.meta.knowledge.matchedConcept,
          intents: searchPayload.meta.knowledge.intents,
          expansion: searchPayload.meta.knowledge.expansion,
          sources: searchPayload.meta.knowledge.sources,
        },
        originalOnly: {
          count: originalOnly.count,
          status: originalOnly.status,
        },
        combinedFilter,
        independence: {
          recommendationCalls,
          answerCalls,
          sourceItemsAfterDiscovery: 20,
        },
        failureStates: {
          failedExpansion,
          emptyExpansion,
          timeoutState,
          emptyState,
        },
        apiCalls: {
          search: searchCalls,
          recommendations: recommendationCalls,
          answers: answerCalls,
        },
        layouts: { desktopLayout, mobileLayout },
        screenshots: [desktopShot, mobileShot],
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    browser.kill();
  });
