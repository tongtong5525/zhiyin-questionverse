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
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3012";
const questionId = "00040f81-cab7-4366-b2cc-ce68120c7f5e";
const query = "机器学习";
const pageUrl = `${baseUrl}/explore?q=${encodeURIComponent(query)}&questionId=${questionId}`;
const cachePath = path.join(
  process.cwd(),
  ".cache",
  "questionverse",
  "zhihu-search-cache.json",
);
const cache = JSON.parse(fs.readFileSync(cachePath, "utf8"));
const cachedSearch = Object.values(cache.entries).find(
  (entry) => entry.value.query === query,
);
assert.ok(cachedSearch, "页面验收必须使用已有“机器学习”真实缓存");
const sparseSearch = structuredClone(cachedSearch.value);
const sparseItem = sparseSearch.items[0];
sparseItem.voteUpCount = null;
sparseItem.commentCount = null;
sparseItem.authorityLevel = null;
sparseItem.createTime = null;
sparseItem.editTime = null;
sparseItem.raw.VoteUpCount = null;
sparseItem.raw.CommentCount = null;
sparseItem.raw.AuthorityLevel = null;
sparseItem.raw.CreateTime = null;
sparseItem.raw.EditTime = null;
sparseItem.publishedAt = "时间未知";
sparseItem.timeBasis = null;

const port = 9342;
const profile = fs.mkdtempSync(
  os.tmpdir() + path.sep + "questionverse-phase-two-",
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

async function main() {
  const target = await getTarget();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  const waiters = new Map();
  const runtimeErrors = [];
  const consoleMessages = [];
  let commandId = 0;
  let searchCalls = 0;
  let recommendationCalls = 0;
  let answerCalls = 0;
  let searchVariant = "real";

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
      consoleMessages.push(
        payload.params.args
          .map((arg) => arg.value ?? arg.description ?? "")
          .join(" "),
      );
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
        const searchValue =
          searchVariant === "sparse" ? sparseSearch : cachedSearch.value;
        void respond(200, {
          ...searchValue,
          meta: { ...searchValue.meta, cached: true },
        });
        return;
      }

      if (
        requestUrl.pathname ===
        "/api/zhihu/question-discovery/recommendations"
      ) {
        recommendationCalls += 1;
        void respond(200, {
          ok: true,
          query,
          retrievedAt: "2026-11-24T15:45:19.443Z",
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
          retrievedAt: "2026-11-24T15:45:22.446Z",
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
      return;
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
    await sleep(700);
  }

  async function waitFor(expression, timeoutMs = 15_000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (await evaluate(expression)) return;
      await sleep(120);
    }
    const bodyText = await evaluate(
      `document.body?.innerText?.slice(0, 7000) ?? ""`,
    );
    const debugShot = await screenshot("phase-two-debug-timeout.png");
    console.error(
      JSON.stringify(
        { bodyText, consoleMessages, runtimeErrors, debugShot },
        null,
        2,
      ),
    );
    throw new Error(`等待条件超时: ${expression}`);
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

  async function setSelect(name, value, expectedCards) {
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
    if (expectedCards !== undefined) {
      await waitFor(
        `document.querySelectorAll(".live-source-card").length === ${expectedCards}`,
      );
    } else {
      await sleep(220);
    }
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
    `document.querySelectorAll(".live-source-card").length === 10`,
  );

  const initial = await evaluate(`(() => ({
    titles: [...document.querySelectorAll(".live-source-content h3")]
      .map((node) => node.textContent.trim()),
    selectValues: Object.fromEntries(
      [...document.querySelectorAll(".live-filter-controls select")]
        .map((select) => [select.name, select.value]),
    ),
    sortOptions: [...document.querySelector('select[name="sort"]').options]
      .map((option) => option.textContent.trim()),
    contentTypeOptions: [...document.querySelector('select[name="contentType"]').options]
      .map((option) => ({
        text: option.textContent.trim(),
        value: option.value,
        disabled: option.disabled,
      })),
    domainOptions: [...document.querySelector('select[name="domain"]').options]
      .map((option) => option.textContent.trim()),
    depthOptions: [...document.querySelector('select[name="depth"]').options]
      .map((option) => option.textContent.trim()),
    bodyText: document.body.innerText,
    classifications: [...document.querySelectorAll(".live-source-card")]
      .map((card) => ({
        contentType: card.dataset.contentType,
        domain: card.dataset.domain,
        depth: card.dataset.depth,
        compositeFields: card.dataset.compositeFields,
        coverageTier: card.dataset.coverageTier,
        compositeText: card.querySelector(".live-composite-evidence")
          ?.textContent.replace(/\\s+/g, " ").trim(),
        classificationText: [...card.querySelectorAll(".live-classification-tag")]
          .map((node) => node.textContent.replace(/\\s+/g, " ").trim()),
      })),
    discoveryResources: performance.getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((name) => name.includes("/api/zhihu/question-discovery/")),
    overflow: document.documentElement.scrollWidth - innerWidth,
  }))()`);
  assert.equal(initial.titles.length, 10);
  assert.deepEqual(initial.selectValues, {
    sort: "composite",
    contentType: "all",
    domain: "all",
    depth: "all",
  });
  assert.deepEqual(initial.sortOptions, [
    "综合推荐",
    "点赞量最高",
    "最新发布",
    "相关度最高",
  ]);
  assert.ok(initial.contentTypeOptions.some((option) => option.text === "知乎回答"));
  assert.ok(initial.contentTypeOptions.some((option) => option.text === "知乎文章"));
  assert.ok(initial.contentTypeOptions.some((option) => option.text === "知乎问题"));
  const aiOption = initial.contentTypeOptions.find((option) =>
    option.text.includes("AI 知识解读"),
  );
  assert.ok(aiOption);
  assert.equal(aiOption.disabled, false);
  assert.match(aiOption.text, /独立区域/);
  assert.deepEqual(initial.domainOptions, [
    "全部领域",
    "科技",
    "教育",
    "文化",
    "社会",
    "生活",
    "艺术",
    "未分类",
  ]);
  assert.deepEqual(initial.depthOptions, [
    "全部深度",
    "入门了解",
    "进阶探索",
    "专业深入",
    "未分类",
  ]);
  assert.ok(initial.bodyText.includes("单次最多返回 10 条"));
  assert.ok(initial.bodyText.includes("不代表知乎全站排名"));
  assert.ok(initial.bodyText.includes("未提供浏览量和收藏量"));
  assert.ok(initial.bodyText.includes("缺失项不以 0 代替"));
  assert.ok(!initial.sortOptions.some((label) => label.includes("浏览")));
  assert.ok(!initial.sortOptions.some((label) => label.includes("收藏")));
  assert.ok(initial.classifications.every((entry) => entry.domain === "technology"));
  assert.ok(
    initial.classifications.every(
      (entry) =>
        entry.compositeFields === "5" &&
        entry.coverageTier === "complete" &&
        entry.compositeText.includes("综合依据 5/5") &&
        entry.compositeText.includes("字段较完整"),
    ),
  );
  assert.ok(
    initial.classifications.every(
      (entry) =>
        entry.classificationText.length === 2 &&
        entry.classificationText[0].includes("领域") &&
        entry.classificationText[1].includes("深度"),
    ),
  );
  assert.deepEqual(initial.discoveryResources, []);
  assert.ok(initial.overflow <= 1);
  assert.equal(searchCalls, 1);

  await setSelect("sort", "votes", 10);
  const voteFirst = await evaluate(
    `document.querySelector(".live-source-content h3").textContent.trim()`,
  );
  assert.equal(voteFirst, "机器学习理论部分感觉很难学怎么办?");

  await setSelect("sort", "latest", 10);
  const latestFirst = await evaluate(
    `document.querySelector(".live-source-content h3").textContent.trim()`,
  );
  assert.equal(latestFirst, "做量化要不要学习机器学习?");

  await setSelect("sort", "relevance", 10);
  const relevanceFirst = await evaluate(
    `document.querySelector(".live-source-content h3").textContent.trim()`,
  );
  assert.equal(relevanceFirst, "做量化要不要学习机器学习?");

  await setSelect("contentType", "answer", 3);
  await setSelect("domain", "technology", 3);
  await setSelect("depth", "advanced", 1);
  const combined = await evaluate(`(() => ({
    count: document.querySelectorAll(".live-source-card").length,
    card: (() => {
      const node = document.querySelector(".live-source-card");
      return node ? {
        contentType: node.dataset.contentType,
        domain: node.dataset.domain,
        depth: node.dataset.depth,
        title: node.querySelector("h3")?.textContent.trim(),
      } : null;
    })(),
    status: document.querySelector(".live-filter-summary span").textContent
      .replace(/\\s+/g, " ").trim(),
    clearVisible: [...document.querySelectorAll(".live-filter-summary button")]
      .some((node) => node.textContent.includes("清除筛选")),
  }))()`);
  assert.equal(combined.count, 1);
  assert.deepEqual(
    {
      contentType: combined.card.contentType,
      domain: combined.card.domain,
      depth: combined.card.depth,
    },
    {
      contentType: "answer",
      domain: "technology",
      depth: "advanced",
    },
  );
  assert.match(combined.status, /过滤前 10 条/);
  assert.match(combined.status, /当前 1 条/);
  assert.ok(combined.clearVisible);

  await clickByText(".live-related-discovery button", "查找相关问题");
  await waitFor(
    `document.querySelectorAll(".live-related-question").length === 5`,
  );
  assert.equal(recommendationCalls, 1);
  assert.equal(
    await evaluate(`document.querySelectorAll(".live-source-card").length`),
    1,
    "问题推荐加载不应改变普通内容筛选结果",
  );
  assert.equal(
    await evaluate(
      `document.querySelectorAll(".live-related-discovery .live-source-card").length`,
    ),
    0,
    "相关问题与普通内容必须是独立区域",
  );
  assert.ok(
    (await evaluate(
      `document.querySelector(".live-related-discovery").innerText`,
    )).includes("知乎真实问题 · 5 条"),
  );

  await setSelect("contentType", "article", 4);
  await setSelect("domain", "art", 0);
  await waitFor(`document.querySelector(".live-filter-empty") !== null`);
  const emptyState = await evaluate(`(() => ({
    text: document.querySelector(".live-filter-empty").innerText,
    currentCount: document.querySelectorAll(".live-source-card").length,
    recommendationCount:
      document.querySelectorAll(".live-related-question").length,
    status: document.querySelector(".live-filter-summary span").textContent
      .replace(/\\s+/g, " ").trim(),
  }))()`);
  assert.match(emptyState.text, /当前筛选组合没有结果/);
  assert.match(emptyState.text, /过滤前有 10 条/);
  assert.equal(emptyState.currentCount, 0);
  assert.equal(emptyState.recommendationCount, 5);
  assert.match(emptyState.status, /当前 0 条/);

  await clickByText(".live-filter-empty button", "清除筛选并查看全部结果");
  await waitFor(
    `document.querySelectorAll(".live-source-card").length === 10`,
  );
  assert.deepEqual(
    await evaluate(`(() => ({
      contentType: document.querySelector('select[name="contentType"]').value,
      domain: document.querySelector('select[name="domain"]').value,
      depth: document.querySelector('select[name="depth"]').value,
      count: document.querySelectorAll(".live-source-card").length,
    }))()`),
    {
      contentType: "all",
      domain: "all",
      depth: "all",
      count: 10,
    },
  );

  await evaluate(
    `(() => {
      const section = document.querySelector(".live-search-filters");
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, section.getBoundingClientRect().top + scrollY - 72);
    })()`,
  );
  await sleep(450);
  const desktopShot = await screenshot("phase-two-search-1440.png");
  const desktopLayout = await evaluate(`(() => {
    const filters = document.querySelector(".live-search-filters");
    const rect = filters.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      width: rect.width,
      top: rect.top,
      overflow: document.documentElement.scrollWidth - innerWidth,
      columns: getComputedStyle(
        document.querySelector(".live-filter-controls"),
      ).gridTemplateColumns,
    };
  })()`);
  assert.ok(desktopLayout.left >= 0);
  assert.ok(desktopLayout.right <= 1441);
  assert.ok(desktopLayout.top >= 60 && desktopLayout.top <= 100);
  assert.ok(desktopLayout.overflow <= 1);

  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await sleep(350);
  await evaluate(
    `(() => {
      const section = document.querySelector(".live-search-filters");
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, section.getBoundingClientRect().top + scrollY - 72);
    })()`,
  );
  await sleep(450);
  const mobileLayout = await evaluate(`(() => {
    const filters = document.querySelector(".live-search-filters");
    const rect = filters.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      width: rect.width,
      top: rect.top,
      overflow: document.documentElement.scrollWidth - innerWidth,
      columns: getComputedStyle(
        document.querySelector(".live-filter-controls"),
      ).gridTemplateColumns,
      selectWidths: [...document.querySelectorAll(".live-filter-controls select")]
        .map((select) => select.getBoundingClientRect().width),
      cardOverflow: [...document.querySelectorAll(".live-source-card")]
        .map((card) => card.scrollWidth - card.clientWidth),
    };
  })()`);
  assert.ok(mobileLayout.left >= 0);
  assert.ok(mobileLayout.right <= 391);
  assert.ok(mobileLayout.top >= 60 && mobileLayout.top <= 100);
  assert.ok(mobileLayout.overflow <= 1);
  assert.equal(mobileLayout.columns.split(" ").length, 1);
  assert.ok(mobileLayout.selectWidths.every((width) => width <= mobileLayout.width));
  assert.ok(mobileLayout.cardOverflow.every((overflow) => overflow <= 1));
  const mobileShot = await screenshot("phase-two-search-390.png");

  searchVariant = "sparse";
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate(pageUrl);
  await waitFor(
    `document.querySelectorAll(".live-source-card").length === 10`,
  );
  const sparseState = await evaluate(`(() => {
    const cards = [...document.querySelectorAll(".live-source-card")];
    const target = cards.find((card) =>
      card.querySelector("h3")?.textContent.includes("做量化要不要学习机器学习"),
    );
    return {
      lastTitle: cards.at(-1)?.querySelector("h3")?.textContent.trim(),
      targetText: target?.innerText ?? "",
      targetFields: target?.dataset.compositeFields,
      targetCoverage: target?.dataset.coverageTier,
      targetComposite: target?.querySelector(".live-composite-evidence")
        ?.textContent.replace(/\\s+/g, " ").trim(),
      completeBeforeSparse:
        cards.slice(0, -1).every((card) =>
          Number(card.dataset.compositeFields) >= 4,
        ),
    };
  })()`);
  assert.equal(
    sparseState.lastTitle,
    "做量化要不要学习机器学习?",
    "只有 RankingScore 的稀疏结果应排在完整结果之后",
  );
  assert.equal(sparseState.targetFields, "1");
  assert.equal(sparseState.targetCoverage, "partial");
  assert.match(sparseState.targetComposite, /综合依据 1\/5/);
  assert.match(sparseState.targetComposite, /字段不足/);
  assert.match(sparseState.targetText, /赞同数未知/);
  assert.match(sparseState.targetText, /评论数未知/);
  assert.match(sparseState.targetText, /权威等级 未知/);
  assert.match(sparseState.targetText, /时间未知/);
  assert.ok(sparseState.completeBeforeSparse);

  assert.equal(searchCalls, 2);
  assert.equal(recommendationCalls, 1);
  assert.equal(answerCalls, 0);
  assert.deepEqual(runtimeErrors, []);

  console.log(
    JSON.stringify(
      {
        result: "phase two browser checks passed",
        query,
        questionId,
        sourceItems: initial.titles.length,
        classifications: initial.classifications,
        sortFirstItems: {
          composite: initial.titles[0],
          votes: voteFirst,
          latest: latestFirst,
          relevance: relevanceFirst,
        },
        combined,
        emptyState,
        recommendationCount: 5,
        sparseMock: sparseState,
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
