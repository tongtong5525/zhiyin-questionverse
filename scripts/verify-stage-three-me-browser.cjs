/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const baseUrl =
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3003";
const chromePaths = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);
const chromePath = chromePaths.find((candidate) => fs.existsSync(candidate));
assert.ok(chromePath, "未找到可用于验收的 Chrome 或 Edge");

const debugPort = 9344;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "questionverse-me-"));
const browser = spawn(
  chromePath,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true },
);

const questionAId = "e677e735-7e54-4d1a-ad79-3240bdb4d5fe";
const questionBId = "00000000-0000-4000-8000-000000000001";
const questionATitle = "大学毕业后应该考研还是直接工作";
const questionBTitle = "AI 会取代教师吗";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getPageTarget() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(
        `http://127.0.0.1:${debugPort}/json/list`,
      );
      const targets = await response.json();
      const page = targets.find((target) => target.type === "page");
      if (page?.webSocketDebuggerUrl) return page;
    } catch {
      // Browser debugging starts shortly after process launch.
    }
    await sleep(250);
  }
  throw new Error("浏览器调试端口没有就绪");
}

async function main() {
  const target = await getPageTarget();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  const eventWaiters = new Map();
  const runtimeErrors = [];
  let commandId = 0;

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++commandId;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });

  const waitForEvent = (method, timeoutMs = 30_000) =>
    new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        eventWaiters.delete(method);
        reject(new Error(`等待浏览器事件超时：${method}`));
      }, timeoutMs);
      eventWaiters.set(method, (params) => {
        clearTimeout(timeout);
        eventWaiters.delete(method);
        resolve(params);
      });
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
      const details = payload.params.exceptionDetails;
      runtimeErrors.push(
        details.exception?.description ||
          details.exception?.value ||
          details.text,
      );
    }
    if (
      payload.method === "Runtime.consoleAPICalled" &&
      payload.params.type === "error"
    ) {
      runtimeErrors.push(
        payload.params.args
          .map((argument) => argument.value || argument.description || "")
          .filter(Boolean)
          .join(" "),
      );
    }

    const waiter = eventWaiters.get(payload.method);
    if (waiter) waiter(payload.params);
  };

  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  await send("Page.enable");
  await send("Runtime.enable");

  async function evaluate(expression) {
    const result = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(
        result.exceptionDetails.exception?.description ||
          result.exceptionDetails.text,
      );
    }
    return result.result.value;
  }

  async function waitFor(expression, timeoutMs = 30_000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      try {
        if (await evaluate(expression)) return;
      } catch {
        // Document transitions can make the next probe transiently invalid.
      }
      await sleep(200);
    }
    throw new Error(`等待页面状态超时：${expression.slice(0, 180)}`);
  }

  async function navigate(url) {
    const loaded = waitForEvent("Page.loadEventFired", 45_000);
    await send("Page.navigate", { url });
    await loaded;
    await waitFor("document.readyState === 'complete'", 15_000);
  }

  async function waitForMe() {
    await waitFor(`(() => {
      const metrics = [...document.querySelectorAll(".knowledge-metrics strong")]
        .map((node) => node.textContent.trim());
      return (
        document.querySelector(".me-shell") &&
        metrics.length === 4 &&
        metrics.every((value) => value && value !== "—")
      );
    })()`, 20_000);
  }

  async function capture(fileName) {
    const screenshot = await send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: true,
    });
    const screenshotDir = path.join(process.cwd(), "shots");
    fs.mkdirSync(screenshotDir, { recursive: true });
    const output = path.join(screenshotDir, fileName);
    fs.writeFileSync(output, Buffer.from(screenshot.data, "base64"));
    return output;
  }

  await navigate(`${baseUrl}/me`);
  await send("Storage.clearDataForOrigin", {
    origin: baseUrl,
    storageTypes: "all",
  });

  const visitedAt = "2026-11-21T12:00:00.000Z";
  const visits = [
    {
      id: questionAId,
      questionId: questionAId,
      question: questionATitle,
      eyebrow: "A 六阶段探索",
      href: `/overview?q=${encodeURIComponent(questionATitle)}&questionId=${questionAId}`,
      visitedAt,
    },
    {
      id: questionBId,
      questionId: questionBId,
      question: questionBTitle,
      eyebrow: "B 六阶段探索",
      href: `/overview?q=${encodeURIComponent(questionBTitle)}&questionId=${questionBId}`,
      visitedAt,
    },
    {
      id: "question:为什么越长大越难交朋友",
      question: "为什么越长大越难交朋友",
      eyebrow: "个人页回归样本",
      href: "/explore?q=%E4%B8%BA%E4%BB%80%E4%B9%88%E8%B6%8A%E9%95%BF%E5%A4%A7%E8%B6%8A%E9%9A%BE%E4%BA%A4%E6%9C%8B%E5%8F%8B",
      visitedAt,
    },
    {
      id: "question:经典作品为什么会被反复重读",
      question: "经典作品为什么会被反复重读",
      eyebrow: "个人页回归样本",
      href: "/explore?q=%E7%BB%8F%E5%85%B8%E4%BD%9C%E5%93%81%E4%B8%BA%E4%BB%80%E4%B9%88%E4%BC%9A%E8%A2%AB%E5%8F%8D%E5%A4%8D%E9%87%8D%E8%AF%BB",
      visitedAt,
    },
  ];

  await evaluate(`(() => {
    localStorage.clear();
    localStorage.setItem(
      "questionverse:explorations:v1",
      ${JSON.stringify(JSON.stringify(visits))}
    );
    localStorage.setItem("questionverse:saved:ai-teacher", "1");
    localStorage.setItem(
      "questionverse:saved:id:${questionBId}",
      "1"
    );
    localStorage.setItem(
      "questionverse:saved:id:${questionAId}",
      "1"
    );
    localStorage.setItem("questionverse:special:ai-teacher", "1");
    localStorage.setItem(
      "questionverse:special:id:${questionBId}",
      "1"
    );
    localStorage.setItem(
      "questionverse:special:id:${questionAId}",
      "1"
    );
    localStorage.setItem(
      "questionverse:judgment:id:${questionAId}",
      "A 的判断"
    );
    return true;
  })()`);

  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate(`${baseUrl}/me`);
  await waitForMe();

  const collection = await evaluate(`(() => {
    const links = [...document.querySelectorAll(".me-collection-list a")];
    return links.map((link) => ({
      kind: link.querySelector("span")?.textContent?.trim() || "",
      title: link.querySelector("strong")?.textContent?.trim() || ""
    }));
  })()`);
  assert.equal(collection.length, 4, "收藏和特别关注迁移后必须各只有一份");
  assert.equal(
    collection.filter((item) => item.kind === "收藏").length,
    2,
    "A/B 收藏应各一份",
  );
  assert.equal(
    collection.filter((item) => item.kind === "特别关注").length,
    2,
    "A/B 特别关注应各一份",
  );
  assert.equal(
    collection.filter((item) => item.title.includes("AI")).length,
    2,
    "AI 旧键与新键不能生成重复卡片",
  );
  assert.equal(
    await evaluate(
      `document.querySelector(".me-judgments")?.querySelectorAll("a").length || 0`,
    ),
    1,
    "我的判断不能重复",
  );

  await evaluate(
    `[...document.querySelectorAll(".tree-mode-toggle button")].find((button) => button.textContent.includes("我的真实树")).click()`,
  );
  const actualTreeReady = `(() => {
      const activeMode = document.querySelector(".tree-mode-toggle button.is-active")
        ?.textContent.includes("我的真实树");
      const metrics = [...document.querySelectorAll(".knowledge-metrics strong")]
        .map((node) => node.textContent.trim());
      const topics = [...document.querySelectorAll(".tree-topic")];
      return (
        activeMode &&
        metrics[0] === "4" &&
        metrics[3] === "1" &&
        topics.length === 4 &&
        topics.filter((topic) => topic.querySelector(".tree-fruit")).length === 1
      );
    })()`;
  try {
    await waitFor(actualTreeReady, 20_000);
  } catch (error) {
    const diagnostic = await evaluate(`(() => ({
      activeMode:
        document.querySelector(".tree-mode-toggle button.is-active")
          ?.textContent.trim() || "",
      metrics: [...document.querySelectorAll(".knowledge-metrics strong")]
        .map((node) => node.textContent.trim()),
      topicCount: document.querySelectorAll(".tree-topic").length,
      fruitCount: document.querySelectorAll(".tree-fruit").length,
      explorations: JSON.parse(
        localStorage.getItem("questionverse:explorations:v1") || "[]"
      ).map((item) => ({
        id: item.id,
        questionId: item.questionId,
        question: item.question
      }))
    }))()`);
    throw new Error(
      `${error instanceof Error ? error.message : String(error)}\n${JSON.stringify(diagnostic)}`,
    );
  }
  await evaluate(`new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  })`);

  const treeState = await evaluate(`(() => {
    const topics = [...document.querySelectorAll(".tree-topic")];
    const metrics = [...document.querySelectorAll(".knowledge-metrics strong")]
      .map((node) => node.textContent.trim());
    return {
      metrics,
      topics: topics.slice(0, 2).map((topic) => ({
        completed: Boolean(topic.querySelector(".tree-fruit")),
        title: topic.querySelector(".knowledge-leaf")
          ? "selectable"
          : ""
      })),
      overflow:
        document.documentElement.scrollWidth > window.innerWidth
    };
  })()`);
  assert.deepEqual(treeState.topics.map((topic) => topic.completed), [
    true,
    false,
  ]);
  assert.equal(treeState.metrics[0], "4");
  assert.equal(treeState.metrics[3], "1");
  assert.equal(treeState.overflow, false);

  async function clickTopicAndWait(selector, expectedTitle, expectedState) {
    await evaluate(`(() => {
      const target = document.querySelector(${JSON.stringify(selector)});
      if (!target) throw new Error("未找到可点击的主题节点");
      target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      return true;
    })()`);
    const detailReady = `(() => {
      const detail = document.querySelector(".tree-topic-detail");
      return (
        detail?.innerText.includes(${JSON.stringify(expectedTitle)}) &&
        detail.innerText.includes(${JSON.stringify(expectedState)})
      );
    })()`;
    await waitFor(detailReady, 10_000);
    await evaluate(`new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    })`);
    await waitFor(detailReady, 5_000);
    return evaluate(`document.querySelector(".tree-topic-detail")?.innerText || ""`);
  }

  const firstDetail = await clickTopicAndWait(
    ".tree-topic .tree-fruit",
    questionATitle,
    "已完成深入探索",
  );
  assert.ok(firstDetail.includes("已完成深入探索"));
  await evaluate(
    `document.querySelector(".tree-topic-detail button").click()`,
  );
  await waitFor(`!document.querySelector(".tree-topic-detail")`);

  const secondDetail = await clickTopicAndWait(
    ".tree-topic:not(:has(.tree-fruit)) .knowledge-leaf",
    questionBTitle,
    "探索叶片",
  );
  assert.ok(secondDetail.includes("探索叶片"));
  assert.ok(!secondDetail.includes("已完成深入探索"));

  const completionConsistency = await evaluate(`(() => ({
    fruitCount: document.querySelectorAll(".tree-fruit").length,
    completionMetric:
      document.querySelectorAll(".knowledge-metrics strong")[3]
        ?.textContent.trim() || ""
  }))()`);
  assert.equal(completionConsistency.fruitCount, 1);
  assert.equal(completionConsistency.completionMetric, "1");

  const desktopScreenshot = await capture("stage-three-me-1440.png");

  await navigate(
    `${baseUrl}/question/ai-teacher?${new URLSearchParams({
      q: questionBTitle,
      questionId: questionBId,
    })}`,
  );
  await waitFor(
    `document.body.innerText.includes("已收藏") && document.body.innerText.includes("特别关注中")`,
    20_000,
  );
  const treeButtons = await evaluate(
    `[...document.querySelectorAll(".tree-hero-actions button")].map((button) => button.textContent.trim())`,
  );
  assert.ok(treeButtons.includes("已收藏"));
  assert.ok(treeButtons.includes("特别关注中"));

  await navigate(`${baseUrl}/me`);
  await waitForMe();
  assert.equal(
    await evaluate(
      `document.querySelectorAll(".me-collection-list a").length`,
    ),
    4,
    "从问题树返回后，新老数据仍不能重复",
  );

  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await navigate(`${baseUrl}/me`);
  await waitForMe();
  const mobileLayout = await evaluate(`(() => ({
    viewport: window.innerWidth,
    overflow: document.documentElement.scrollWidth > window.innerWidth,
    duplicateAiCards: [...document.querySelectorAll(".me-collection-list strong")]
      .filter((node) => node.textContent.includes("AI")).length,
    collectionCards:
      document.querySelectorAll(".me-collection-list a").length
  }))()`);
  assert.equal(mobileLayout.viewport, 390);
  assert.equal(mobileLayout.overflow, false);
  assert.equal(mobileLayout.duplicateAiCards, 2);
  assert.equal(mobileLayout.collectionCards, 4);

  const mobileScreenshot = await capture("stage-three-me-390.png");
  assert.deepEqual(runtimeErrors, []);

  console.log(
    JSON.stringify(
      {
        result: "stage-three /me browser checks passed",
        collection,
        treeMetrics: treeState.metrics,
        treeCompletion: treeState.topics.map((topic) => topic.completed),
        completionConsistency,
        treeButtons,
        mobileLayout,
        screenshots: [desktopScreenshot, mobileScreenshot],
        runtimeErrors,
      },
      null,
      2,
    ),
  );

  socket.close();
  browser.kill();
}

main().catch((error) => {
  console.error(error);
  browser.kill();
  process.exit(1);
});
