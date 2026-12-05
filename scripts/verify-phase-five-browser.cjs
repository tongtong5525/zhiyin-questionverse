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
  process.env.QUESTIONVERSE_TEST_BASE || "http://127.0.0.1:3018";
const mockUrl =
  process.env.ZHIDA_MOCK_BASE || "http://127.0.0.1:3998";
const evidenceFile = path.join(
  process.cwd(),
  "shots",
  "phase-five-live-evidence.json",
);
assert.ok(fs.existsSync(evidenceFile), "请先运行真实五词探针");
const evidence = JSON.parse(fs.readFileSync(evidenceFile, "utf8"));
const cases = (evidence.cases || []).filter(
  (entry) => entry.search?.ok && entry.identity?.questionId,
);
assert.equal(cases.length, 5, "五词必须全部具有真实检索与 questionId");

const port = 9350;
const profile = fs.mkdtempSync(
  os.tmpdir() + path.sep + "questionverse-phase-five-",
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

async function control(payload) {
  const response = await fetch(`${mockUrl}/__control`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  assert.equal(response.ok, true);
  return response.json();
}

async function stats() {
  const response = await fetch(`${mockUrl}/__stats`, {
    cache: "no-store",
  });
  assert.equal(response.ok, true);
  return response.json();
}

async function main() {
  await control({
    scenario: "success",
    quotaRemaining: 12,
    resetCounters: true,
  });

  const target = await getTarget();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  const waiters = new Map();
  const runtimeErrors = [];
  const consoleErrors = [];
  const searchRequests = [];
  const recommendationRequests = [];
  let commandId = 0;
  let delayNextSearch = true;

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

    if (payload.method === "Network.requestWillBeSent") {
      const url = new URL(payload.params.request.url);
      if (url.pathname === "/api/search") {
        searchRequests.push({
          query: url.searchParams.get("q"),
          expand: url.searchParams.get("expand"),
        });
      }
    }

    if (payload.method === "Fetch.requestPaused") {
      const url = new URL(payload.params.request.url);
      const requestId = payload.params.requestId;
      if (url.pathname === "/api/search" && delayNextSearch) {
        delayNextSearch = false;
        setTimeout(() => {
          void send("Fetch.continueRequest", { requestId });
        }, 700);
        return;
      }
      if (
        url.pathname ===
        "/api/zhihu/question-discovery/recommendations"
      ) {
        const query = url.searchParams.get("q");
        recommendationRequests.push(query);
        const liveCase = cases.find((entry) => entry.query === query);
        assert.ok(liveCase?.recommendation?.ok);
        void send("Fetch.fulfillRequest", {
          requestId,
          responseCode: 200,
          responseHeaders: [
            {
              name: "Content-Type",
              value: "application/json; charset=utf-8",
            },
            { name: "Cache-Control", value: "no-store" },
          ],
          body: Buffer.from(
            JSON.stringify({
              ok: true,
              query,
              retrievedAt: liveCase.search.retrievedAt,
              quotaGroup: "question_discovery",
              items: liveCase.recommendation.items,
              meta: {
                count: liveCase.recommendation.items.length,
                cached: true,
                provider: "zhihu",
              },
            }),
            "utf8",
          ).toString("base64"),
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
  await send("Network.enable");
  await send("Fetch.enable", {
    patterns: [
      {
        urlPattern: `${new URL(baseUrl).origin}/api/search*`,
        requestStage: "Request",
      },
      {
        urlPattern: `${new URL(baseUrl).origin}/api/zhihu/question-discovery/recommendations*`,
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
      throw new Error(
        result.exceptionDetails.exception?.description ??
          result.exceptionDetails.text,
      );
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
  }

  async function waitFor(expression, timeoutMs = 20_000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (await evaluate(expression)) return;
      await sleep(80);
    }
    const snapshot = await evaluate(`(() => ({
      text: document.body?.innerText?.slice(0, 14000) ?? "",
      url: location.href,
      aiStatus: document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus,
      aiFilterStatus: document.querySelector(".live-ai-filter-state")?.dataset.aiFilterStatus,
      cards: document.querySelectorAll(".live-source-card").length,
    }))()`);
    throw new Error(
      `等待条件超时: ${expression}\n${JSON.stringify(snapshot)}\n${runtimeErrors.join(
        "\n",
      )}`,
    );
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
    await sleep(180);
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
    assert.equal(clicked, true, `找不到元素: ${text}`);
    await sleep(180);
  }

  async function scrollToSelector(selector) {
    await evaluate(`(() => {
      const target = document.querySelector(${JSON.stringify(selector)});
      if (!target) return false;
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, target.getBoundingClientRect().top + scrollY - 72);
      return true;
    })()`);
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

  const pageReports = [];
  let firstPage;
  for (const [index, entry] of cases.entries()) {
    const pageUrl = new URL("/explore", baseUrl);
    pageUrl.searchParams.set("q", entry.query);
    pageUrl.searchParams.set("questionId", entry.identity.questionId);
    await navigate(pageUrl.toString());

    if (index === 0) {
      await waitFor(`document.querySelector(".live-loading") !== null`, 5000);
      const loadingText = await evaluate(
        `document.querySelector(".live-loading")?.innerText ?? ""`,
      );
      assert.match(loadingText, /正在寻找/);
      assert.match(loadingText, /真实回答/);
    }

    await waitFor(
      `document.querySelectorAll(".live-source-card").length > 0`,
      25_000,
    );
    assert.equal(
      await evaluate(`document.querySelector("#live-search-input")?.value`),
      entry.query,
    );

    const initial = await evaluate(`(() => {
      const cards = [...document.querySelectorAll(".live-source-card")];
      const contentOptions = [...document.querySelectorAll(
        'select[name="contentType"] option',
      )].map((option) => ({
        value: option.value,
        text: option.textContent.trim(),
        disabled: option.disabled,
      }));
      return {
        count: cards.length,
        urls: cards.map((card) =>
          card.querySelector(".live-source-footer a")?.href ?? "",
        ),
        titles: cards.map((card) =>
          card.querySelector(".live-source-content h3")?.textContent.trim() ?? "",
        ),
        summaries: cards.map((card) =>
          card.querySelector(".live-source-content > p")?.textContent.trim() ?? "",
        ),
        authors: cards.map((card) =>
          card.querySelector(".live-author")?.textContent.trim() ?? "",
        ),
        meta: cards.map((card) =>
          card.querySelector(".live-source-meta")?.innerText ?? "",
        ),
        footers: cards.map((card) =>
          card.querySelector(".live-source-footer")?.innerText ?? "",
        ),
        contentKinds: cards.map((card) => card.dataset.contentType),
        domains: cards.map((card) => card.dataset.domain),
        depths: cards.map((card) => card.dataset.depth),
        categories: cards.map((card) => card.dataset.knowledgeCategory),
        contentOptions,
        sortOptions: [...document.querySelectorAll(
          'select[name="sort"] option',
        )].map((option) => option.textContent.trim()),
        summaryText: document.querySelector(".live-filter-summary")?.innerText ??
          "",
        pageText: document.body.innerText,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    })()`);

    assert.equal(initial.count, entry.search.sourceCount);
    assert.equal(new Set(initial.urls).size, initial.urls.length);
    assert.ok(initial.urls.every((url) => /^https:\/\/[^/]*zhihu\.com\//.test(url)));
    assert.ok(initial.titles.every(Boolean));
    assert.ok(initial.summaries.every(Boolean));
    assert.ok(initial.authors.every(Boolean));
    assert.ok(
      initial.meta.every((text) =>
        /知乎回答|知乎文章|知乎问题|内容类型未知/.test(text),
      ),
    );
    assert.ok(
      initial.meta.every((text) => /领域 ·|深度 ·|主分类 ·/.test(text)),
    );
    assert.ok(
      initial.footers.every((text) =>
        /赞同|评论/.test(text),
      ),
    );
    assert.ok(
      initial.meta.some((text) => /\d{4}[./年]\d{1,2}/.test(text)) ||
        initial.pageText.includes("时间未知"),
    );
    assert.deepEqual(initial.sortOptions, [
      "综合推荐",
      "点赞量最高",
      "最新发布",
      "相关度最高",
    ]);
    const aiOption = initial.contentOptions.find((option) =>
      option.text.includes("AI 知识解读"),
    );
    assert.ok(aiOption);
    assert.equal(aiOption.disabled, false);
    assert.match(aiOption.text, /独立区域/);
    assert.ok(initial.overflow <= 1);

    const sortFirst = {};
    for (const sort of ["composite", "votes", "latest", "relevance"]) {
      await setSelect("sort", sort);
      sortFirst[sort] = await evaluate(
        `document.querySelector(".live-source-content h3")?.textContent.trim() ?? ""`,
      );
    }
    assert.ok(Object.values(sortFirst).every(Boolean));

    await setSelect("sort", "composite");
    const combination = await evaluate(`(() => {
      const card = [...document.querySelectorAll(".live-source-card")]
        .find((node) =>
          ["answer", "article", "question"].includes(node.dataset.contentType),
        ) || document.querySelector(".live-source-card");
      if (!card) return null;
      const category = card.dataset.knowledgeCategory;
      const categoryLabel = {
        direct: "直接匹配",
        extension: "知识延伸",
        application: "实际应用",
        case: "案例探索",
      }[category];
      return {
        contentType: card.dataset.contentType,
        domain: card.dataset.domain,
        depth: card.dataset.depth,
        category,
        categoryLabel,
        title: card.querySelector("h3")?.textContent.trim(),
      };
    })()`);
    assert.ok(combination);
    if (["answer", "article", "question"].includes(combination.contentType)) {
      await setSelect("contentType", combination.contentType);
    }
    await setSelect("domain", combination.domain);
    await setSelect("depth", combination.depth);
    await clickByText(
      ".live-knowledge-category-filter button",
      combination.categoryLabel,
    );
    await sleep(180);
    const combined = await evaluate(`(() => {
      const cards = [...document.querySelectorAll(".live-source-card")];
      return {
        count: cards.length,
        matching: cards.every((card) =>
          card.dataset.domain === ${JSON.stringify(combination.domain)} &&
          card.dataset.depth === ${JSON.stringify(combination.depth)} &&
          card.dataset.knowledgeCategory === ${JSON.stringify(
            combination.category,
          )} &&
          (
            ${JSON.stringify(combination.contentType)} === "unknown" ||
            card.dataset.contentType === ${JSON.stringify(
              combination.contentType,
            )}
          )
        ),
        titles: cards.map((card) =>
          card.querySelector("h3")?.textContent.trim() ?? "",
        ),
        status: document.querySelector(".live-filter-summary")?.innerText ?? "",
      };
    })()`);
    assert.ok(combined.count > 0);
    assert.equal(combined.matching, true);
    assert.ok(combined.titles.includes(combination.title));

    await clickByText(".live-filter-summary button", "清除筛选");
    await waitFor(
      `document.querySelectorAll(".live-source-card").length === ${initial.count}`,
    );

    let relevanceFilter = null;
    if (entry.query === "关联规则") {
      await clickByText(
        ".live-related-discovery button",
        "查找相关问题",
      );
      await waitFor(
        `document.querySelector(".live-discovery-empty") !== null`,
      );
      relevanceFilter = await evaluate(`(() => ({
        text: document.querySelector(".live-discovery-empty").innerText,
        visibleQuestions: document.querySelectorAll(
          ".live-related-question",
        ).length,
      }))()`);
      assert.match(relevanceFilter.text, /候选未命中当前专业关系/);
      assert.match(relevanceFilter.text, /知乎返回了 5 个候选/);
      assert.match(relevanceFilter.text, /没有标为“相关问题”/);
      assert.equal(relevanceFilter.visibleQuestions, 0);
    }

    const report = {
      query: entry.query,
      questionId: entry.identity.questionId,
      questionCreated: entry.identity.created,
      sourceCount: initial.count,
      uniqueUrls: new Set(initial.urls).size,
      contentKinds: [...new Set(initial.contentKinds)],
      domains: [...new Set(initial.domains)],
      depths: [...new Set(initial.depths)],
      categories: [...new Set(initial.categories)],
      sortFirst,
      combination,
      combinedCount: combined.count,
      relevanceFilter,
      completeCardFields: true,
      overflow: initial.overflow,
    };
    pageReports.push(report);
    if (index === 0) firstPage = report;
  }

  const first = cases[0];
  await navigate(
    `${baseUrl}/explore?q=${encodeURIComponent(
      first.query,
    )}&questionId=${first.identity.questionId}`,
  );
  await waitFor(`document.querySelectorAll(".live-source-card").length > 0`);
  await scrollToSelector(".live-search-filters");
  const sourceCountBeforeAi = await evaluate(
    `document.querySelectorAll(".live-source-card").length`,
  );
  await setSelect("contentType", "ai-interpretation");
  await waitFor(
    `document.querySelector(".live-ai-filter-state")?.dataset.aiFilterStatus === "idle"`,
  );
  await waitFor(
    `document.activeElement?.id === "live-zhida-interpretation"`,
    5000,
  );
  const aiIdle = await evaluate(`(() => {
    const panel = document.querySelector(".live-zhida-panel");
    return {
      sourceCount: document.querySelectorAll(".live-source-card").length,
      filterText: document.querySelector(".live-ai-filter-state").innerText,
      summary: document.querySelector(".live-filter-summary").innerText,
      panelText: panel.innerText,
      filterActive: panel.dataset.aiFilterActive,
      selected: document.querySelector('select[name="contentType"]').value,
      activeElement: document.activeElement?.id,
      aiCardsInSources: document.querySelectorAll(
        ".live-source-list .live-zhida-panel",
      ).length,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  })()`);
  assert.equal(aiIdle.sourceCount, sourceCountBeforeAi);
  assert.equal(aiIdle.selected, "ai-interpretation");
  assert.equal(aiIdle.filterActive, "true");
  assert.equal(aiIdle.activeElement, "live-zhida-interpretation");
  assert.match(aiIdle.filterText, /尚未生成/);
  assert.match(aiIdle.filterText, /独立 AI 区域待生成/);
  assert.match(aiIdle.panelText, /AI 知识解读尚未生成/);
  assert.match(aiIdle.summary, /知乎来源/);
  assert.match(aiIdle.summary, /AI 独立区域 尚未生成/);
  assert.equal(aiIdle.aiCardsInSources, 0);
  assert.ok(aiIdle.overflow <= 1);
  const aiIdleShot = await screenshot("phase-five-ai-filter-1440.png");

  const beforeStart = await stats();
  assert.equal(beforeStart.chatCalls, 0);
  await clickByText(".live-zhida-start", "AI 帮我理解这个知识");
  await waitFor(
    `document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus === "generating"`,
    10_000,
  );
  const generating = await evaluate(`(() => ({
    status: document.querySelector(".live-zhida-panel").dataset.zhidaStatus,
    filterStatus: document.querySelector(".live-ai-filter-state").dataset.aiFilterStatus,
    text: document.querySelector(".live-zhida-panel").innerText,
    answer: document.querySelector(".live-zhida-answer-body")?.textContent ?? "",
  }))()`);
  assert.equal(generating.filterStatus, "generating");
  assert.match(generating.text, /生成中|等待首字|首字已显示/);
  await waitFor(
    `document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus === "complete"`,
    15_000,
  );
  const completed = await evaluate(`(() => {
    const panel = document.querySelector(".live-zhida-panel");
    const answer = panel.querySelector(".live-zhida-answer-body");
    return {
      status: panel.dataset.zhidaStatus,
      filterStatus: document.querySelector(".live-ai-filter-state").dataset.aiFilterStatus,
      filterText: document.querySelector(".live-ai-filter-state").innerText,
      summary: document.querySelector(".live-filter-summary").innerText,
      answer: answer.textContent,
      answerOverflowY: getComputedStyle(answer).overflowY,
      answerMaxHeight: getComputedStyle(answer).maxHeight,
      answerHorizontalOverflow: answer.scrollWidth - answer.clientWidth,
      sourceCount: document.querySelectorAll(".live-source-card").length,
      aiCardsInSources: document.querySelectorAll(
        ".live-source-list .live-zhida-panel",
      ).length,
      aiLinks: panel.querySelectorAll("a[href]").length,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  })()`);
  assert.equal(completed.filterStatus, "complete");
  assert.match(completed.filterText, /已生成|缓存已重放/);
  assert.match(completed.summary, /已生成|缓存已重放/);
  assert.ok(completed.answer.length > 100);
  assert.match(completed.answer, /机器学习|人工智能|AI/);
  assert.equal(completed.answerOverflowY, "auto");
  assert.notEqual(completed.answerMaxHeight, "none");
  assert.ok(completed.answerHorizontalOverflow <= 1);
  assert.equal(completed.sourceCount, sourceCountBeforeAi);
  assert.equal(completed.aiCardsInSources, 0);
  assert.equal(completed.aiLinks, 0);
  assert.ok(completed.overflow <= 1);
  assert.equal((await stats()).chatCalls, 1);

  await clickByText(".live-zhida-start", "重新展示这份解读");
  await waitFor(
    `document.querySelector(".live-zhida-status-line strong")?.textContent.includes("缓存结果")`,
  );
  assert.equal(
    (await stats()).chatCalls,
    1,
    "缓存重放不得再次调用上游",
  );

  await scrollToSelector(".live-search-filters");
  await clickByText(".live-ai-filter-state button", "定位到独立 AI 区域");
  await waitFor(
    `document.activeElement?.id === "live-zhida-interpretation"`,
    5000,
  );

  await scrollToSelector(".live-search-filters");
  const desktopShot = await screenshot("phase-five-search-1440.png");
  const desktopLayout = await evaluate(`(() => {
    const filters = document.querySelector(".live-search-filters");
    const card = document.querySelector(".live-source-card");
    const filterRect = filters.getBoundingClientRect();
    return {
      filterLeft: filterRect.left,
      filterRight: filterRect.right,
      filterColumns: getComputedStyle(
        document.querySelector(".live-filter-controls"),
      ).gridTemplateColumns,
      cardOverflow: card.scrollWidth - card.clientWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  })()`);
  assert.ok(desktopLayout.filterLeft >= 0);
  assert.ok(desktopLayout.filterRight <= 1441);
  assert.ok(desktopLayout.cardOverflow <= 1);
  assert.ok(desktopLayout.overflow <= 1);

  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await sleep(300);
  await scrollToSelector(".live-ai-filter-state");
  const mobileFilter = await evaluate(`(() => {
    const state = document.querySelector(".live-ai-filter-state");
    const rect = state.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      columns: getComputedStyle(state).flexDirection,
      buttonContained: [...state.querySelectorAll("button")].every((button) => {
        const buttonRect = button.getBoundingClientRect();
        return buttonRect.left >= rect.left && buttonRect.right <= rect.right + 1;
      }),
      overflow: document.documentElement.scrollWidth - innerWidth,
      cardOverflow: [...document.querySelectorAll(".live-source-card")]
        .map((card) => card.scrollWidth - card.clientWidth),
    };
  })()`);
  assert.ok(mobileFilter.left >= 0);
  assert.ok(mobileFilter.right <= 391);
  assert.equal(mobileFilter.columns, "column");
  assert.equal(mobileFilter.buttonContained, true);
  assert.ok(mobileFilter.overflow <= 1);
  assert.ok(mobileFilter.cardOverflow.every((value) => value <= 1));
  await scrollToSelector(".live-zhida-panel");
  const mobileAi = await evaluate(`(() => {
    const panel = document.querySelector(".live-zhida-panel");
    const answer = panel.querySelector(".live-zhida-answer-body");
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      panelOverflow: panel.scrollWidth - panel.clientWidth,
      answerOverflow: answer.scrollWidth - answer.clientWidth,
      modeColumns: getComputedStyle(panel.querySelector(".live-zhida-mode"))
        .gridTemplateColumns,
    };
  })()`);
  assert.ok(mobileAi.overflow <= 1);
  assert.ok(mobileAi.panelOverflow <= 1);
  assert.ok(mobileAi.answerOverflow <= 1);
  assert.equal(mobileAi.modeColumns.split(" ").length, 1);
  const mobileShot = await screenshot("phase-five-ai-filter-390.png");

  await control({ scenario: "stream-error", quotaRemaining: 10 });
  await clickByText(".live-zhida-mode button", "快速解读");
  await waitFor(
    `document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus === "idle"`,
  );
  await scrollToSelector(".live-zhida-panel");
  await clickByText(".live-zhida-start", "AI 帮我理解这个知识");
  await waitFor(
    `document.querySelector(".live-ai-filter-state")?.dataset.aiFilterStatus === "error"`,
  );
  const aiFailure = await evaluate(`(() => ({
    filterStatus: document.querySelector(".live-ai-filter-state").dataset.aiFilterStatus,
    filterText: document.querySelector(".live-ai-filter-state").innerText,
    panelText: document.querySelector(".live-zhida-panel").innerText,
    sourceCount: document.querySelectorAll(".live-source-card").length,
    overflow: document.documentElement.scrollWidth - innerWidth,
  }))()`);
  assert.equal(aiFailure.filterStatus, "error");
  assert.match(aiFailure.filterText, /生成失败/);
  assert.match(aiFailure.filterText, /不等同于知乎来源为空/);
  assert.match(aiFailure.panelText, /STREAM_ERROR/);
  assert.equal(aiFailure.sourceCount, sourceCountBeforeAi);
  assert.ok(aiFailure.overflow <= 1);

  assert.deepEqual(runtimeErrors, []);
  assert.deepEqual(consoleErrors, []);
  assert.equal(searchRequests.length, 6);
  assert.ok(searchRequests.every((request) => request.expand === "1"));
  assert.deepEqual(recommendationRequests, ["关联规则"]);
  const finalStats = await stats();
  assert.deepEqual(finalStats.validationFailures, []);

  console.log(
    JSON.stringify(
      {
        result: "phase five browser checks passed",
        pages: pageReports,
        aiFilter: {
          idle: aiIdle,
          generating,
          completed,
          failure: aiFailure,
          filterModeColumns: mobileAi.modeColumns,
        },
        searchRequests,
        recommendationRequests,
        layouts: {
          firstPage,
          desktopLayout,
          mobileFilter,
          mobileAi,
        },
        mockStats: finalStats,
        runtimeErrors,
        consoleErrors,
        screenshots: [aiIdleShot, desktopShot, mobileShot],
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
