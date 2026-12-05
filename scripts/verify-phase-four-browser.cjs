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
  process.env.QUESTIONVERSE_TEST_BASE || "http://127.0.0.1:3017";
const mockUrl =
  process.env.ZHIDA_MOCK_BASE || "http://127.0.0.1:3997";
const questionId = "00040f81-cab7-4366-b2cc-ce68120c7f5e";
const query = "机器学习";
const pageUrl = `${baseUrl}/explore?q=${encodeURIComponent(query)}&questionId=${questionId}`;
const port = 9347;
const profile = fs.mkdtempSync(
  os.tmpdir() + path.sep + "questionverse-phase-four-",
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

function searchPayload() {
  const raw = {
    Title: "机器学习入门：从数据中学习",
    Headline: "从数据中寻找模式。",
    ContentType: "Answer",
    ContentID: "phase-four-source",
    ContentText: "机器学习通过样本估计模式，并关注模型在新数据上的泛化表现。",
    Url: "https://www.zhihu.com/answer/phase-four-source",
    VoteUpCount: 12,
    CommentCount: 3,
    AuthorName: "测试来源",
    AuthorSignature: null,
    AuthorAvatar: null,
    AuthorBadge: null,
    AuthorBadgeText: null,
    EditTime: 1764000000,
    CreateTime: 1764000000,
    AuthorityLevel: "2",
    RankingScore: 0.91,
    CommentInfoList: [],
  };
  const item = {
    id: "phase-four-source",
    title: raw.Title,
    author: raw.AuthorName,
    authorBadge: "",
    authorSignature: null,
    contentType: "知乎回答",
    excerpt: raw.ContentText,
    excerptBasis: "ContentText",
    url: raw.Url,
    publishedAt: "2025-11-25",
    timeBasis: "CreateTime",
    createTime: raw.CreateTime,
    editTime: raw.EditTime,
    authorityLevel: raw.AuthorityLevel,
    rankingScore: raw.RankingScore,
    voteUpCount: raw.VoteUpCount,
    commentCount: raw.CommentCount,
    retrievalOrigin: "original",
    knowledgeCategory: {
      value: "direct",
      label: "直接匹配",
      confidence: 1,
      evidence: ["原查询返回"],
      reason: "用于第四阶段浏览器回归的固定真实结构 mock。",
    },
    raw,
  };
  return {
    ok: true,
    query,
    retrievedAt: "2026-11-25T09:00:00.000Z",
    items: [item],
    meta: {
      count: 1,
      searchHashId: "phase-four-browser",
      cached: true,
      provider: "zhihu",
    },
  };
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
  const aiRequests = [];
  const discoveryRequests = [];
  let commandId = 0;
  let searchCalls = 0;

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
      if (url.pathname === "/api/zhihu/zhida") {
        aiRequests.push({
          method: payload.params.request.method,
          timestamp: payload.params.timestamp,
        });
      }
      if (url.pathname.startsWith("/api/zhihu/question-discovery/")) {
        discoveryRequests.push(url.pathname);
      }
    }

    if (payload.method === "Fetch.requestPaused") {
      const url = new URL(payload.params.request.url);
      const requestId = payload.params.requestId;
      if (url.pathname === "/api/search") {
        searchCalls += 1;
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
            JSON.stringify(searchPayload()),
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
    await sleep(450);
  }

  async function waitFor(expression, timeoutMs = 20_000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (await evaluate(expression)) return;
      await sleep(80);
    }
    const snapshot = await evaluate(`(() => ({
      text: document.body?.innerText?.slice(0, 14000) ?? "",
      status: document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus,
    }))()`);
    throw new Error(
      `等待条件超时: ${expression}\n${JSON.stringify(snapshot)}\n${runtimeErrors.join("\n")}`,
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
    await sleep(120);
  }

  async function clickSelector(selector) {
    const clicked = await evaluate(`(() => {
      const target = document.querySelector(${JSON.stringify(selector)});
      if (!target) return false;
      target.click();
      return true;
    })()`);
    assert.equal(clicked, true, `找不到元素: ${selector}`);
    await sleep(120);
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
  await waitFor(`document.querySelector(".live-zhida-panel") !== null`);
  await waitFor(`document.querySelectorAll(".live-source-card").length === 1`);

  const beforeClick = await stats();
  const initial = await evaluate(`(() => {
    const panel = document.querySelector(".live-zhida-panel");
    const selected = panel.querySelector(".live-zhida-mode .is-active");
    return {
      status: panel.dataset.zhidaStatus,
      selected: selected?.textContent.replace(/\\s+/g, " ").trim(),
      startText: panel.querySelector(".live-zhida-start")?.textContent.trim(),
      disclaimer: panel.querySelector(".live-zhida-disclaimer")?.textContent.trim(),
      answer: panel.querySelector(".live-zhida-answer-body")?.textContent ?? "",
      panelText: panel.innerText,
      sourceCount: document.querySelectorAll(".live-source-card").length,
      aiLinks: panel.querySelectorAll("a[href]").length,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  })()`);
  assert.equal(beforeClick.chatCalls, 0, "点击前不得调用直答");
  assert.equal(aiRequests.length, 0, "点击前不得请求本站直答接口");
  assert.equal(initial.status, "idle");
  assert.match(initial.selected, /智能探索/);
  assert.match(initial.startText, /AI 帮我理解这个知识/);
  assert.equal(
    initial.disclaimer,
    "AI 生成内容，尚未提供结构化可核验引用；请结合上方真实知乎原文核验。",
  );
  assert.equal(initial.answer, "");
  assert.equal(initial.aiLinks, 0, "AI 区域不得生成引用链接");
  assert.match(initial.panelText, /知乎直答生成内容/);
  assert.match(initial.panelText, /非知乎原文/);
  assert.ok(initial.overflow <= 1);
  assert.deepEqual(discoveryRequests, [], "不得自动调用问题推荐或摘要");

  await evaluate(`(() => {
    window.__phaseFourProbe = {
      firstAt: null,
      completeAt: null,
      startAt: performance.now(),
    };
    const panel = document.querySelector(".live-zhida-panel");
    const observer = new MutationObserver(() => {
      const answer = panel.querySelector(".live-zhida-answer-body")?.textContent ?? "";
      if (answer && !window.__phaseFourProbe.firstAt) {
        window.__phaseFourProbe.firstAt = performance.now();
      }
      if (
        panel.dataset.zhidaStatus === "complete" &&
        !window.__phaseFourProbe.completeAt
      ) {
        window.__phaseFourProbe.completeAt = performance.now();
      }
    });
    observer.observe(panel, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
    window.__phaseFourObserver = observer;
    return true;
  })()`);
  await clickByText(".live-zhida-start", "AI 帮我理解这个知识");
  await waitFor(
    `document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus === "complete"`,
    15_000,
  );

  const streamed = await evaluate(`(() => {
    const panel = document.querySelector(".live-zhida-panel");
    const answer = panel.querySelector(".live-zhida-answer-body");
    const lastSource = [...document.querySelectorAll(".live-source-card")].at(-1);
    const style = getComputedStyle(answer);
    return {
      ...window.__phaseFourProbe,
      status: panel.dataset.zhidaStatus,
      answer: answer.textContent,
      statusLine: panel.querySelector(".live-zhida-status-line").innerText,
      reasoning: panel.querySelector(".live-zhida-reasoning")?.textContent ?? "",
      overflowY: style.overflowY,
      maxHeight: style.maxHeight,
      answerScrollable: answer.scrollHeight > answer.clientHeight,
      answerHorizontalOverflow: answer.scrollWidth - answer.clientWidth,
      afterSources: Boolean(
        lastSource &&
          lastSource.compareDocumentPosition(panel) &
            Node.DOCUMENT_POSITION_FOLLOWING
      ),
      aiLinks: panel.querySelectorAll("a[href]").length,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  })()`);
  assert.equal(streamed.status, "complete");
  assert.ok(streamed.firstAt);
  assert.ok(streamed.completeAt);
  assert.ok(
    streamed.completeAt - streamed.firstAt >= 200,
    `首字 ${streamed.firstAt} 必须明显早于完成 ${streamed.completeAt}`,
  );
  assert.match(streamed.answer, /机器学习/);
  assert.match(streamed.answer, /核验条件 30/);
  assert.match(streamed.statusLine, /生成完成/);
  assert.match(streamed.reasoning, /先区分定义/);
  assert.equal(streamed.overflowY, "auto");
  assert.notEqual(streamed.maxHeight, "none");
  assert.equal(streamed.answerScrollable, true);
  assert.ok(streamed.answerHorizontalOverflow <= 1);
  assert.equal(streamed.afterSources, true);
  assert.equal(streamed.aiLinks, 0);
  assert.ok(streamed.overflow <= 1);

  const successStats = await stats();
  assert.equal(successStats.chatCalls, 1);
  assert.equal(successStats.lastModel, "zhida-agent");
  assert.deepEqual(successStats.lastBodyKeys, [
    "messages",
    "model",
    "stream",
  ]);
  assert.equal(successStats.authHeaderPresent, true);
  assert.equal(successStats.timestampIsSeconds, true);
  assert.deepEqual(successStats.validationFailures, []);

  await clickByText(".live-zhida-start", "重新展示这份解读");
  await waitFor(
    `document.querySelector(".live-zhida-status-line strong")?.textContent.includes("缓存结果")`,
  );
  const cachedState = await evaluate(`(() => {
    const panel = document.querySelector(".live-zhida-panel");
    return {
      status: panel.dataset.zhidaStatus,
      statusLine: panel.querySelector(".live-zhida-status-line").innerText,
      answer: panel.querySelector(".live-zhida-answer-body").textContent,
    };
  })()`);
  assert.equal(cachedState.status, "complete");
  assert.match(cachedState.statusLine, /缓存重放|缓存结果/);
  assert.match(cachedState.answer, /机器学习/);
  assert.equal(
    (await stats()).chatCalls,
    1,
    "缓存重放不能再消耗一次直答额度",
  );

  await clickByText(".live-zhida-mode button", "快速解读");
  await waitFor(
    `document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus === "idle"`,
  );
  assert.equal(
    await evaluate(
      `document.querySelector(".live-zhida-answer-body")?.textContent ?? ""`,
    ),
    "",
    "切换模式必须清空旧答案",
  );

  await control({ scenario: "slow", quotaRemaining: 12 });
  await sleep(120);
  await clickByText(".live-zhida-start", "AI 帮我理解这个知识");
  await waitFor(
    `document.querySelector(".live-zhida-answer-body")?.textContent?.includes("机器学习")`,
  );
  await clickByText(".live-zhida-cancel", "取消本次生成");
  await waitFor(
    `document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus === "cancelled"`,
  );
  await sleep(120);
  const cancelled = await evaluate(`(() => {
    const panel = document.querySelector(".live-zhida-panel");
    return {
      status: panel.dataset.zhidaStatus,
      answer: panel.querySelector(".live-zhida-answer-body")?.textContent ?? "",
      text: panel.innerText,
    };
  })()`);
  assert.equal(cancelled.status, "cancelled");
  assert.match(cancelled.answer, /机器学习/);
  assert.match(cancelled.text, /本次生成已取消/);
  assert.ok((await stats()).aborted >= 1, "取消必须中止上游流");

  await clickByText(".live-zhida-mode button", "深度思考");
  await waitFor(
    `document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus === "idle"`,
  );
  assert.equal(
    await evaluate(
      `document.querySelector(".live-zhida-answer-body")?.textContent ?? ""`,
    ),
    "",
    "取消后的旧流不得写入新模式",
  );

  async function runThinkingScenario(scenario, expectedCode) {
    await control({ scenario, quotaRemaining: 12 });
    await sleep(120);
    await clickSelector(".live-zhida-start");
    await waitFor(
      `document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus === "error" && document.querySelector(".live-zhida-error")?.innerText.includes(${JSON.stringify(
        expectedCode,
      )})`,
      scenario === "timeout" ? 6000 : 15_000,
    );
    return evaluate(`(() => ({
      error: document.querySelector(".live-zhida-error").innerText,
      answer: document.querySelector(".live-zhida-answer-body")?.textContent ?? "",
      status: document.querySelector(".live-zhida-panel").dataset.zhidaStatus,
    }))()`);
  }

  const streamError = await runThinkingScenario(
    "stream-error",
    "STREAM_ERROR",
  );
  assert.match(streamError.error, /生成过程中/);
  assert.match(streamError.answer, /机器学习/);

  await control({ scenario: "abrupt", quotaRemaining: 12 });
  await sleep(120);
  await clickSelector(".live-zhida-start");
  await waitFor(
    `document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus === "error" && document.querySelector(".live-zhida-error")?.innerText.includes("STREAM_INCOMPLETE")`,
  );
  const incomplete = await evaluate(
    `document.querySelector(".live-zhida-error").innerText`,
  );
  assert.match(incomplete, /没有正常完成|不完整/);

  const timeoutState = await runThinkingScenario("timeout", "TIMEOUT");
  assert.match(timeoutState.error, /超时/);

  const rateState = await runThinkingScenario("rate", "RATE_LIMIT");
  assert.match(rateState.error, /请求受限/);

  const authState = await runThinkingScenario("auth", "AUTH_INVALID");
  assert.match(authState.error, /鉴权失败/);

  await control({ scenario: "success", quotaRemaining: 0 });
  await sleep(120);
  const callsBeforeQuota = (await stats()).chatCalls;
  await clickSelector(".live-zhida-start");
  await waitFor(
    `document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus === "error" && document.querySelector(".live-zhida-error")?.innerText.includes("QUOTA_EXCEEDED")`,
  );
  assert.equal(
    (await stats()).chatCalls,
    callsBeforeQuota,
    "额度为 0 时不得发送上游业务请求",
  );
  const quotaState = await evaluate(
    `document.querySelector(".live-zhida-error").innerText`,
  );
  assert.match(quotaState, /额度已用完/);

  await control({ scenario: "network", quotaRemaining: 10 });
  await sleep(700);
  await clickSelector(".live-zhida-start");
  await waitFor(
    `document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus === "error" && document.querySelector(".live-zhida-error")?.innerText.includes("NETWORK_ERROR")`,
  );
  assert.match(
    await evaluate(`document.querySelector(".live-zhida-error").innerText`),
    /连接不上/,
  );

  const invalidResponse = await evaluate(`fetch("/api/zhihu/zhida", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: ${JSON.stringify(query)},
      model: "unsupported-model"
    })
  }).then(async (response) => ({
    status: response.status,
    body: await response.json()
  }))`);
  assert.equal(invalidResponse.status, 400);
  assert.equal(invalidResponse.body.error.code, "INVALID_PARAMETERS");
  assert.equal(invalidResponse.body.error.retryable, false);

  await control({
    scenario: "slow",
    quotaRemaining: 10,
    resetCounters: true,
  });
  await sleep(120);
  const duplicateBody = JSON.stringify({
    query,
    model: "zhida-thinking-1p5",
    questionId,
  });
  const firstConcurrent = await fetch(`${baseUrl}/api/zhihu/zhida`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: duplicateBody,
  });
  assert.equal(firstConcurrent.ok, true);
  const duplicate = await fetch(`${baseUrl}/api/zhihu/zhida`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: duplicateBody,
  });
  const duplicatePayload = await duplicate.json();
  assert.equal(duplicate.status, 409);
  assert.equal(
    duplicatePayload.error.code,
    "GENERATION_IN_PROGRESS",
  );
  await firstConcurrent.body?.cancel();
  await sleep(120);

  await control({ scenario: "success", quotaRemaining: 10 });
  await clickByText(".live-zhida-mode button", "智能探索");
  await waitFor(
    `document.querySelector(".live-zhida-panel")?.dataset.zhidaStatus === "idle"`,
  );
  const chatBeforeCacheNavigation = (await stats()).chatCalls;
  await clickByText(".live-zhida-start", "AI 帮我理解这个知识");
  await waitFor(
    `document.querySelector(".live-zhida-status-line strong")?.textContent.includes("缓存结果")`,
  );
  assert.equal(
    (await stats()).chatCalls,
    chatBeforeCacheNavigation,
    "重新打开同一 query+model 必须命中完整回答缓存",
  );

  await evaluate(
    `(() => {
      const panel = document.querySelector(".live-zhida-panel");
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, panel.getBoundingClientRect().top + scrollY - 72);
    })()`,
  );
  await sleep(350);
  const desktopShot = await screenshot("phase-four-zhida-1440.png");
  const desktopLayout = await evaluate(`(() => {
    const panel = document.querySelector(".live-zhida-panel");
    const answer = document.querySelector(".live-zhida-answer-body");
    const rect = panel.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      overflow: document.documentElement.scrollWidth - innerWidth,
      panelOverflow: panel.scrollWidth - panel.clientWidth,
      answerOverflow: answer.scrollWidth - answer.clientWidth,
      answerScrollable: answer.scrollHeight > answer.clientHeight,
    };
  })()`);
  assert.ok(desktopLayout.left >= 0);
  assert.ok(desktopLayout.right <= 1441);
  assert.ok(desktopLayout.overflow <= 1);
  assert.ok(desktopLayout.panelOverflow <= 1);
  assert.ok(desktopLayout.answerOverflow <= 1);
  assert.equal(desktopLayout.answerScrollable, true);

  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await sleep(350);
  await evaluate(
    `(() => {
      const panel = document.querySelector(".live-zhida-panel");
      window.scrollTo(0, panel.getBoundingClientRect().top + scrollY - 64);
    })()`,
  );
  await sleep(300);
  const mobileLayout = await evaluate(`(() => {
    const panel = document.querySelector(".live-zhida-panel");
    const answer = document.querySelector(".live-zhida-answer-body");
    const rect = panel.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      overflow: document.documentElement.scrollWidth - innerWidth,
      panelOverflow: panel.scrollWidth - panel.clientWidth,
      answerOverflow: answer.scrollWidth - answer.clientWidth,
      modeColumns: getComputedStyle(
        panel.querySelector(".live-zhida-mode"),
      ).gridTemplateColumns,
      allControlsContained: [...panel.querySelectorAll("button")].every(
        (button) => {
          const buttonRect = button.getBoundingClientRect();
          return (
            buttonRect.left >= rect.left - 1 &&
            buttonRect.right <= rect.right + 1
          );
        },
      ),
    };
  })()`);
  assert.ok(mobileLayout.left >= 0);
  assert.ok(mobileLayout.right <= 391);
  assert.ok(mobileLayout.overflow <= 1);
  assert.ok(mobileLayout.panelOverflow <= 1);
  assert.ok(mobileLayout.answerOverflow <= 1);
  assert.equal(mobileLayout.modeColumns.split(" ").length, 1);
  assert.equal(mobileLayout.allControlsContained, true);
  const mobileShot = await screenshot("phase-four-zhida-390.png");

  assert.deepEqual(runtimeErrors, []);
  assert.deepEqual(consoleErrors, []);
  assert.equal(searchCalls, 1);
  assert.deepEqual(discoveryRequests, []);
  const finalStats = await stats();
  assert.deepEqual(finalStats.validationFailures, []);
  assert.ok(
    aiRequests.length >= 8,
    "浏览器必须通过真实本站 Route Handler 发起主动直答请求",
  );

  console.log(
    JSON.stringify(
      {
        result: "phase four browser checks passed",
        query,
        questionId,
        preClickCalls: {
          aiRouteRequests: 0,
          upstreamChatCalls: beforeClick.chatCalls,
          discoveryRequests: discoveryRequests.length,
        },
        streaming: {
          firstAt: streamed.firstAt,
          completeAt: streamed.completeAt,
          firstToDoneMs: streamed.completeAt - streamed.firstAt,
          answerChars: streamed.answer.length,
        },
        cache: {
          statusLine: cachedState.statusLine,
          upstreamCallsAfterReplay: (await stats()).chatCalls,
        },
        cancellation: cancelled,
        errors: {
          streamError: streamError.error,
          incomplete,
          timeout: timeoutState.error,
          rateLimit: rateState.error,
          auth: authState.error,
          quota: quotaState,
          duplicate: duplicatePayload.error,
          invalidParameters: invalidResponse.body.error,
        },
        layouts: { desktopLayout, mobileLayout },
        screenshots: [desktopShot, mobileShot],
        finalMockStats: finalStats,
        runtimeErrors,
        consoleErrors,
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
