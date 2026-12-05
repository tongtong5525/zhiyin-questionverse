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

const debugPort = 9343;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "questionverse-stage3-"));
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

const questionA =
  "大学毕业后应该考研还是直接工作";
const questionB = "AI 会取代教师吗";
const questionAId = "e677e735-7e54-4d1a-ad79-3240bdb4d5fe";
const questionBId = "00000000-0000-4000-8000-000000000001";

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

function journeyUrl(stage, question, questionId) {
  const route =
    stage === "overview"
      ? "/overview"
      : `/question/postgrad-or-job/${stage}`;
  return `${baseUrl}${route}?${new URLSearchParams({
    q: question,
    questionId,
  })}`;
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
  await send("Storage.clearDataForOrigin", {
    origin: baseUrl,
    storageTypes: "all",
  });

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

  async function waitFor(expression, timeoutMs = 45_000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      try {
        if (await evaluate(expression)) return;
      } catch {
        // The next navigation/document transition can make the probe transient.
      }
      await sleep(250);
    }
    let pageState = "";
    try {
      pageState = await evaluate(
        `JSON.stringify({
          url: location.href,
          text: document.body?.innerText?.slice(0, 600) || "",
          localKeys: Object.keys(localStorage),
          sessionKeys: Object.keys(sessionStorage)
        })`,
      );
    } catch {}
    throw new Error(
      `等待页面状态超时：${expression.slice(0, 160)}\n${pageState}\n${JSON.stringify(
        runtimeErrors,
      )}`,
    );
  }

  async function navigate(url) {
    const loaded = waitForEvent("Page.loadEventFired", 45_000);
    await send("Page.navigate", { url });
    await loaded;
    await waitFor("document.readyState === 'complete'", 15_000);
  }

  async function readStorage(area, key) {
    return evaluate(
      `JSON.parse(${area}.getItem(${JSON.stringify(key)}) || 'null')`,
    );
  }

  async function storageKeys(area) {
    return evaluate(`Object.keys(${area})`);
  }

  async function waitForIframeNavigation(selector = ".nav") {
    await waitFor(
      `(() => {
        const frame = document.querySelector("iframe");
        const doc = frame && frame.contentDocument;
        return Boolean(doc && doc.readyState === "complete" && doc.querySelector(${JSON.stringify(
          selector,
        )}));
      })()`,
      60_000,
    );
  }

  async function selectCollisionPair(questionId, startIndex = 0) {
    await waitFor(
      `(() => {
        const doc = document.querySelector("iframe")?.contentDocument;
        return Boolean(doc && doc.querySelectorAll(".slip").length >= ${startIndex + 2});
      })()`,
      60_000,
    );
    await evaluate(
      `(() => {
        const doc = document.querySelector("iframe").contentDocument;
        const slips = doc.querySelectorAll(".slip");
        slips[${startIndex}].click();
        slips[${startIndex + 1}].click();
        return true;
      })()`,
    );
    const key = `zhiyin.collision-pair:id:${questionId}`;
    await waitFor(
      `localStorage.getItem(${JSON.stringify(key)}) !== null`,
      15_000,
    );
    const pair = await readStorage("localStorage", key);
    assert.equal(pair.length, 2, "观点碰撞必须保存两个观点");
    assert.notEqual(pair[0], pair[1], "观点碰撞不能重复选择同一观点");
    return pair;
  }

  async function visitOverview(question, questionId) {
    await navigate(journeyUrl("overview", question, questionId));
    const sessionKey = `questionverse:live-journey:v1:${questionId}`;
    await waitFor(
      `sessionStorage.getItem(${JSON.stringify(sessionKey)}) !== null`,
      45_000,
    );
    const visitedKey = `zhiyin-visited-deep-stages:id:${questionId}`;
    await waitFor(
      `localStorage.getItem(${JSON.stringify(visitedKey)}) !== null`,
      15_000,
    );
    return {
      sessionKey,
      session: await readStorage("sessionStorage", sessionKey),
      visited: await readStorage("localStorage", visitedKey),
    };
  }

  async function visitRuntimeStage(stage, question, questionId, mark) {
    await navigate(journeyUrl(stage, question, questionId));
    await waitForIframeNavigation(stage === "time-machine" || stage === "epoch-echo"
      ? ".journey-global-nav"
      : ".nav");
    const visitedKey = `zhiyin-visited-deep-stages:id:${questionId}`;
    await waitFor(
      `JSON.parse(localStorage.getItem(${JSON.stringify(visitedKey)}) || '[]').includes(${mark})`,
      20_000,
    );
    return readStorage("localStorage", visitedKey);
  }

  async function capture(fileName) {
    const screenshot = await send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: false,
    });
    const screenshotDir = path.join(process.cwd(), "shots");
    fs.mkdirSync(screenshotDir, { recursive: true });
    const output = path.join(screenshotDir, fileName);
    fs.writeFileSync(output, Buffer.from(screenshot.data, "base64"));
    return output;
  }

  const AOverview = await visitOverview(questionA, questionAId);
  const BOverview = await visitOverview(questionB, questionBId);
  assert.notEqual(AOverview.sessionKey, BOverview.sessionKey);
  assert.equal(AOverview.session.question, questionA);
  assert.equal(BOverview.session.question, questionB);
  assert.deepEqual(AOverview.visited, [1]);
  assert.deepEqual(BOverview.visited, [1]);
  assert.ok(
    !(await storageKeys("sessionStorage")).some((key) =>
      key.startsWith("questionverse:live-journey:v1:question:"),
    ),
    "实时旅程缓存不得回退到未按 questionId 隔离的旧键",
  );

  const AVisitedAfterTimeMachine = await visitRuntimeStage(
    "time-machine",
    questionA,
    questionAId,
    2,
  );
  const BVisitedBeforeItsTimeMachine = await readStorage(
    "localStorage",
    `zhiyin-visited-deep-stages:id:${questionBId}`,
  );
  assert.ok(AVisitedAfterTimeMachine.includes(2));
  assert.ok(!BVisitedBeforeItsTimeMachine.includes(2));

  const arrivalKeyA = `zhiyin-chronos-arrival:id:${questionAId}`;
  await waitFor(
    `localStorage.getItem(${JSON.stringify(arrivalKeyA)}) !== null`,
    45_000,
  );
  const arrivalA = await readStorage("localStorage", arrivalKeyA);
  assert.equal(arrivalA.questionId, questionAId);
  assert.ok(arrivalA.sourceId);
  assert.ok(arrivalA.url.startsWith("http"));

  await visitRuntimeStage("epoch-echo", questionA, questionAId, 3);
  await visitRuntimeStage("factors", questionA, questionAId, 4);

  await navigate(journeyUrl("collision", questionA, questionAId));
  const pairA = await selectCollisionPair(questionAId);
  await visitRuntimeStage("collision", questionA, questionAId, 5);

  await navigate(journeyUrl("rethink", questionA, questionAId));
  await waitForIframeNavigation();
  await waitFor(
    `(() => {
      const text = document.querySelector("iframe")?.contentDocument?.body?.innerText || "";
      return text.includes("本次实际比较");
    })()`,
    60_000,
  );
  const rethinkTextA = await evaluate(
    `document.querySelector("iframe").contentDocument.body.innerText`,
  );
  await evaluate(
    `document.querySelector("iframe").contentDocument.querySelector("[data-fav]").click()`,
  );
  const favoriteKeyA = `zhiyin.favorites:id:${questionAId}`;
  await waitFor(
    `JSON.parse(localStorage.getItem(${JSON.stringify(favoriteKeyA)}) || '[]').length > 0`,
  );
  const favoritesA = await readStorage("localStorage", favoriteKeyA);
  await visitRuntimeStage("rethink", questionA, questionAId, 6);
  const visitedA = await readStorage(
    "localStorage",
    `zhiyin-visited-deep-stages:id:${questionAId}`,
  );
  assert.deepEqual(visitedA, [1, 2, 3, 4, 5, 6]);

  await navigate(journeyUrl("rethink", questionB, questionBId));
  await waitForIframeNavigation();
  await waitFor(
    `(() => {
      const text = document.querySelector("iframe")?.contentDocument?.body?.innerText || "";
      return text.includes("本次没有记录到两条实际选中的观点");
    })()`,
    60_000,
  );
  const rethinkTextBIsolated = await evaluate(
    `document.querySelector("iframe").contentDocument.body.innerText`,
  );
  const favoriteKeyB = `zhiyin.favorites:id:${questionBId}`;
  assert.equal(
    await evaluate(
      `JSON.parse(localStorage.getItem(${JSON.stringify(
        favoriteKeyB,
      )}) || '[]').length`,
    ),
    0,
    "B 不应看到 A 的收藏",
  );
  assert.notEqual(rethinkTextA, rethinkTextBIsolated);

  await visitRuntimeStage("time-machine", questionB, questionBId, 2);
  const arrivalKeyB = `zhiyin-chronos-arrival:id:${questionBId}`;
  await waitFor(
    `localStorage.getItem(${JSON.stringify(arrivalKeyB)}) !== null`,
    45_000,
  );
  const arrivalB = await readStorage("localStorage", arrivalKeyB);
  assert.equal(arrivalB.questionId, questionBId);
  assert.notEqual(arrivalA.sourceId, arrivalB.sourceId);
  await visitRuntimeStage("epoch-echo", questionB, questionBId, 3);
  await visitRuntimeStage("factors", questionB, questionBId, 4);

  await navigate(journeyUrl("collision", questionB, questionBId));
  const pairB = await selectCollisionPair(questionBId, 1);
  assert.notDeepEqual(pairB, pairA);
  await visitRuntimeStage("collision", questionB, questionBId, 5);

  await navigate(journeyUrl("rethink", questionB, questionBId));
  await waitForIframeNavigation();
  await waitFor(
    `(() => {
      const text = document.querySelector("iframe")?.contentDocument?.body?.innerText || "";
      return text.includes("本次实际比较");
    })()`,
    60_000,
  );
  const rethinkTextBActual = await evaluate(
    `document.querySelector("iframe").contentDocument.body.innerText`,
  );
  assert.notEqual(rethinkTextA, rethinkTextBActual);
  await visitRuntimeStage("rethink", questionB, questionBId, 6);
  const visitedB = await readStorage(
    "localStorage",
    `zhiyin-visited-deep-stages:id:${questionBId}`,
  );
  assert.deepEqual(visitedB, [1, 2, 3, 4, 5, 6]);

  const pairAAfterB = await readStorage(
    "localStorage",
    `zhiyin.collision-pair:id:${questionAId}`,
  );
  const favoritesAAfterB = await readStorage("localStorage", favoriteKeyA);
  const visitedAAfterB = await readStorage(
    "localStorage",
    `zhiyin-visited-deep-stages:id:${questionAId}`,
  );
  assert.deepEqual(pairAAfterB, pairA);
  assert.deepEqual(favoritesAAfterB, favoritesA);
  assert.deepEqual(visitedAAfterB, visitedA);

  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate(journeyUrl("collision", questionA, questionAId));
  await waitForIframeNavigation();
  await waitFor(
    `Boolean(document.querySelector("iframe")?.contentDocument?.querySelector("canvas"))`,
    30_000,
  );
  await waitFor(
    `(() => {
      const loader = document.querySelector("iframe")?.contentDocument?.querySelector(".loader");
      return !loader || loader.classList.contains("hide");
    })()`,
    20_000,
  );
  await sleep(1200);
  const desktopLayout = await evaluate(
    `(() => {
      const frame = document.querySelector("iframe");
      const doc = frame.contentDocument;
      return {
        topOverflow: document.documentElement.scrollWidth > window.innerWidth,
        frameOverflow: doc.documentElement.scrollWidth > frame.clientWidth,
        nav: Boolean(doc.querySelector(".nav")),
        canvasWidth: doc.querySelector("canvas")?.width || 0,
      };
    })()`,
  );
  assert.equal(desktopLayout.topOverflow, false);
  assert.equal(desktopLayout.frameOverflow, false);
  assert.equal(desktopLayout.nav, true);
  assert.ok(desktopLayout.canvasWidth > 0);
  const desktopScreenshot = await capture("stage-three-collision-1440.png");

  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await navigate(journeyUrl("time-machine", questionA, questionAId));
  await waitForIframeNavigation(".journey-global-nav");
  await waitFor(
    `Boolean(document.querySelector("iframe")?.contentDocument?.querySelector("canvas"))`,
    30_000,
  );
  await waitFor(
    `(() => {
      const loader = document.querySelector("iframe")?.contentDocument?.querySelector(".loader");
      return !loader || loader.classList.contains("hide");
    })()`,
    20_000,
  );
  await sleep(1200);
  const mobileLayout = await evaluate(
    `(() => {
      const frame = document.querySelector("iframe");
      const doc = frame.contentDocument;
      return {
        viewport: window.innerWidth,
        topOverflow: document.documentElement.scrollWidth > window.innerWidth,
        frameWidth: frame.clientWidth,
        frameOverflow: doc.documentElement.scrollWidth > frame.clientWidth,
        nav: Boolean(doc.querySelector(".journey-global-nav")),
        canvasWidth: doc.querySelector("canvas")?.width || 0,
      };
    })()`,
  );
  assert.equal(mobileLayout.viewport, 390);
  assert.equal(mobileLayout.topOverflow, false);
  assert.equal(mobileLayout.frameOverflow, false);
  assert.equal(mobileLayout.nav, true);
  assert.ok(mobileLayout.canvasWidth > 0);
  const mobileScreenshot = await capture("stage-three-time-machine-390.png");

  assert.deepEqual(runtimeErrors, []);

  console.log(
    JSON.stringify(
      {
        result: "stage-three A/B browser checks passed",
        questionAId,
        questionBId,
        sessionKeysIsolated: true,
        visitedA,
        visitedB,
        pairA,
        pairB,
        favoritesA,
        arrivalSourceA: arrivalA.sourceId,
        arrivalSourceB: arrivalB.sourceId,
        rethinkUsedActualPairs: true,
        favoriteAndVisitedStateSurvivedAtoBtoA: true,
        desktopLayout,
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
