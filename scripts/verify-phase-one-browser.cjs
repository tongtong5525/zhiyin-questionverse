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
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3011";
const questionId = "58e68586-6ce2-4921-b27b-64818f62b416";
const query = "AI 生成的图像算艺术吗";
const pageUrl = `${baseUrl}/explore?q=${encodeURIComponent(query)}&questionId=${questionId}`;
const port = 9341;
const profile = fs.mkdtempSync(
  os.tmpdir() + path.sep + "questionverse-phase-one-",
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
  let recommendationCalls = 0;
  let answerCalls = 0;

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
              Title:
                "许多量化团队用机器学习 7×24 筛选因子，标准多依赖统计指标，黑箱式的统计套利是不是一场危险的游戏？",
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
        const question = requestUrl.searchParams.get("questionUrl");
        const offset = Number(requestUrl.searchParams.get("offset"));

        if (question === "https://www.zhihu.com/question/266291909") {
          if (offset === 0) {
            void respond(200, {
              ok: true,
              questionUrl: question,
              retrievedAt: "2026-11-24T15:45:22.446Z",
              quotaGroup: "question_discovery",
              items: [
                {
                  ContentType: "Answer",
                  ContentToken: "answer-token-1",
                  Url: "https://www.zhihu.com/question/67868508/answer/2108614751819392910",
                  Summary:
                    "这是服务端返回的回答摘要测试文本，用于检查来源边界。",
                },
              ],
              paging: {
                IsEnd: false,
                NextOffset: 5,
                Totals: null,
                IsComplete: true,
              },
              meta: { count: 1, cached: false, provider: "zhihu" },
            });
          } else {
            void respond(200, {
              ok: true,
              questionUrl: question,
              retrievedAt: "2026-11-24T15:46:22.446Z",
              quotaGroup: "question_discovery",
              items: [
                {
                  ContentType: "Answer",
                  ContentToken: "answer-token-2",
                  Url: "https://zhuanlan.zhihu.com/p/2102712758873612899",
                  Summary: "第二阶段服务端摘要，用于验证 NextOffset 分页。",
                },
              ],
              paging: {
                IsEnd: true,
                NextOffset: null,
                Totals: 2,
                IsComplete: true,
              },
              meta: { count: 1, cached: false, provider: "zhihu" },
            });
          }
          return;
        }

        if (question === "https://www.zhihu.com/question/7859966761") {
          void respond(429, {
            ok: false,
            error: {
              code: "QUOTA_EXCEEDED",
              message: "今日问题发现额度已用完；问题推荐与回答摘要共用这一额度。",
              quotaRemaining: 0,
            },
          });
          return;
        }

        if (
          question ===
          "https://www.zhihu.com/question/1928284479711056225"
        ) {
          void respond(504, {
            ok: false,
            error: {
              code: "TIMEOUT",
              message: "知乎问题发现接口超时，本次请求没有自动重试。",
            },
          });
          return;
        }

        if (question === "https://www.zhihu.com/question/8601210295") {
          void respond(200, {
            ok: true,
            questionUrl: question,
            retrievedAt: "2026-11-24T15:47:22.446Z",
            quotaGroup: "question_discovery",
            items: [],
            paging: {
              IsEnd: false,
              NextOffset: null,
              Totals: null,
              IsComplete: false,
            },
            meta: { count: 0, cached: false, provider: "zhihu" },
          });
          return;
        }

        void respond(200, {
          ok: true,
          questionUrl: question,
          retrievedAt: "2026-11-24T15:48:22.446Z",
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
      `document.body?.innerText?.slice(0, 5000) ?? ""`,
    );
    const debugShot = await screenshot("phase-one-debug-timeout.png");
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
    `document.querySelector(".live-related-discovery") !== null`,
  );

  const beforeDemand = await evaluate(`(() => ({
    discoveryResources: performance.getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((name) => name.includes("/api/zhihu/question-discovery/")),
    rawRankingVisible: document.body.innerText.includes("原始 RankingScore"),
    authorityVisible: document.body.innerText.includes("权威等级"),
    countLabelsVisible:
      document.body.innerText.includes("赞同") &&
      document.body.innerText.includes("评论"),
    retryButtonCount: [...document.querySelectorAll(".live-related-discovery button")]
      .filter((node) => node.textContent.includes("查找相关问题")).length,
    overflow: document.documentElement.scrollWidth - innerWidth,
  }))()`);
  assert.deepEqual(beforeDemand.discoveryResources, []);
  assert.equal(beforeDemand.retryButtonCount, 1);
  assert.ok(beforeDemand.rawRankingVisible);
  assert.ok(beforeDemand.authorityVisible);
  assert.ok(beforeDemand.countLabelsVisible);
  assert.ok(beforeDemand.overflow <= 1);

  await clickByText(
    ".live-related-discovery button",
    "查找相关问题",
  );
  await waitFor(
    `document.querySelectorAll(".live-related-question").length === 5`,
  );
  assert.equal(recommendationCalls, 1);
  const recommendationState = await evaluate(`(() => ({
    count: document.querySelectorAll(".live-related-question").length,
    titles: [...document.querySelectorAll(".live-related-question a strong")]
      .map((node) => node.textContent.trim()),
    links: [...document.querySelectorAll(".live-related-question > div > a")]
      .map((node) => node.getAttribute("href")),
  }))()`);
  assert.equal(recommendationState.count, 5);
  assert.equal(new Set(recommendationState.links).size, 5);

  await clickByText(
    ".live-related-question button",
    "按需查看回答摘要",
  );
  await waitFor(
    `document.querySelectorAll(".live-answer-summary").length === 1`,
  );
  const answerFirst = await evaluate(`(() => {
    const panel = document.querySelector(".live-answer-panel");
    return {
      text: panel?.innerText ?? "",
      links: [...(panel?.querySelectorAll("a") ?? [])]
        .map((node) => node.getAttribute("href")),
      hasLoadMore: Boolean(panel?.querySelector(".live-load-more-answers")),
    };
  })()`);
  assert.ok(answerFirst.text.includes("服务端回答摘要"));
  assert.ok(!answerFirst.text.includes("AI 摘要"));
  assert.ok(!answerFirst.text.includes("回答全文"));
  assert.ok(answerFirst.hasLoadMore);
  assert.ok(answerFirst.links.every((link) => link?.startsWith("https://")));

  await clickByText(".live-load-more-answers", "加载更多回答摘要");
  await waitFor(
    `document.querySelectorAll(".live-answer-summary").length === 2`,
  );
  const paginationEnd = await evaluate(
    `document.querySelector(".live-answer-panel").innerText`,
  );
  assert.ok(paginationEnd.includes("服务端标记已到末页"));
  assert.ok(paginationEnd.includes("第二阶段服务端摘要"));
  assert.equal(
    await evaluate(
      `document.querySelectorAll(".live-load-more-answers").length`,
    ),
    0,
  );

  await clickByText(
    ".live-related-question:nth-child(2) button",
    "按需查看回答摘要",
  );
  await waitFor(
    `document.querySelector(".live-related-question:nth-child(2) .live-discovery-error") !== null`,
  );
  const quotaError = await evaluate(
    `document.querySelector(".live-related-question:nth-child(2) .live-discovery-error").innerText`,
  );
  assert.ok(quotaError.includes("今日问题发现额度已用完"));
  assert.ok(quotaError.includes("剩余额度：0"));
  assert.ok(
    !(await evaluate(
      `Boolean(document.querySelector(".live-related-question:nth-child(2) .live-discovery-error button"))`,
    )),
    "额度耗尽不应提供可直接重复消耗额度的按钮",
  );

  await clickByText(
    ".live-related-question:nth-child(3) button",
    "按需查看回答摘要",
  );
  await waitFor(
    `document.querySelector(".live-related-question:nth-child(3) .live-discovery-error") !== null`,
  );
  assert.ok(
    (
      await evaluate(
        `document.querySelector(".live-related-question:nth-child(3) .live-discovery-error").innerText`,
      )
    ).includes("问题发现请求超时"),
  );

  await clickByText(
    ".live-related-question:nth-child(4) button",
    "按需查看回答摘要",
  );
  await waitFor(
    `document.querySelector(".live-related-question:nth-child(4) .live-pagination-state.is-warning") !== null`,
  );
  assert.ok(
    (
      await evaluate(
        `document.querySelector(".live-related-question:nth-child(4) .live-pagination-state.is-warning").innerText`,
      )
    ).includes("已停止继续加载"),
  );

  await clickByText(
    ".live-related-question:nth-child(5) button",
    "按需查看回答摘要",
  );
  await waitFor(
    `document.querySelector(".live-related-question:nth-child(5) .live-answer-empty") !== null`,
  );
  assert.ok(
    (
      await evaluate(
        `document.querySelector(".live-related-question:nth-child(5)").innerText`,
      )
    ).includes("服务端标记已到末页"),
  );

  assert.equal(recommendationCalls, 1);
  assert.equal(answerCalls, 6);
  await clickByText(
    ".live-related-question:nth-child(1) button",
    "按需查看回答摘要",
  );
  await waitFor(
    `document.querySelector(".live-related-question:nth-child(1) .live-answer-panel") !== null`,
  );
  const cachedCollapseCallsBefore = answerCalls;
  await clickByText(
    ".live-related-question:nth-child(1) button",
    "收起回答摘要",
  );
  await clickByText(
    ".live-related-question:nth-child(1) button",
    "按需查看回答摘要",
  );
  assert.equal(
    answerCalls,
    cachedCollapseCallsBefore,
    "折叠后重新展开不应重复请求",
  );
  assert.equal(answerCalls, 7);

  await evaluate(
    `(() => {
      const section = document.querySelector(".live-related-discovery");
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, section.getBoundingClientRect().top + scrollY - 72);
    })()`,
  );
  await sleep(450);
  const desktopShot = await screenshot("phase-one-discovery-1440.png");
  const desktopLayout = await evaluate(`(() => {
    const section = document.querySelector(".live-related-discovery");
    const rect = section.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      width: rect.width,
      top: rect.top,
      overflow: document.documentElement.scrollWidth - innerWidth,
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
      const section = document.querySelector(".live-related-discovery");
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, section.getBoundingClientRect().top + scrollY - 72);
    })()`,
  );
  await sleep(450);
  const mobileLayout = await evaluate(`(() => {
    const section = document.querySelector(".live-related-discovery");
    const rect = section.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      width: rect.width,
      top: rect.top,
      overflow: document.documentElement.scrollWidth - innerWidth,
      questionColumns: getComputedStyle(
        document.querySelector(".live-related-question"),
      ).gridTemplateColumns,
    };
  })()`);
  assert.ok(mobileLayout.left >= 0);
  assert.ok(mobileLayout.right <= 391);
  assert.ok(mobileLayout.top >= 60 && mobileLayout.top <= 100);
  assert.ok(mobileLayout.overflow <= 1);
  const mobileShot = await screenshot("phase-one-discovery-390.png");

  assert.deepEqual(runtimeErrors, []);
  console.log(
    JSON.stringify(
      {
        result: "phase one browser checks passed",
        beforeDemand,
        recommendationState,
        answerFirst,
        paginationEnd,
        quotaError,
        callCounts: { recommendationCalls, answerCalls },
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
