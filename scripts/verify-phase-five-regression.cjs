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
const query = "机器学习";
const questionId = "00040f81-cab7-4366-b2cc-ce68120c7f5e";
const identity = new URLSearchParams({ q: query, questionId }).toString();
const routes = [
  { name: "home", path: "/" },
  { name: "search-initial", path: "/explore" },
  { name: "search", path: `/explore?${identity}` },
  { name: "topic", path: "/topic/science-world" },
  { name: "following", path: "/following", iframe: true },
  { name: "profile", path: "/me", iframe: true },
  { name: "garden", path: "/garden", iframe: true },
  { name: "timeline", path: `/timeline?${identity}` },
  { name: "overview", path: `/overview?${identity}` },
  {
    name: "time-machine",
    path: `/question/postgrad-or-job/time-machine?${identity}`,
    iframe: true,
  },
  {
    name: "epoch-echo",
    path: `/question/postgrad-or-job/epoch-echo?${identity}`,
    iframe: true,
  },
  {
    name: "factors",
    path: `/question/postgrad-or-job/factors?${identity}`,
    iframe: true,
  },
  {
    name: "collision",
    path: `/question/postgrad-or-job/collision?${identity}`,
    iframe: true,
  },
  {
    name: "rethink",
    path: `/question/postgrad-or-job/rethink?${identity}`,
    iframe: true,
  },
  {
    name: "trea-runtime",
    path: "/trea-runtime/epoch-echo/scene-1-time-v2.html",
  },
];
const errorMarkers = [
  "Application error",
  "Internal Server Error",
  "This page could not be found",
  "问题身份校验未通过",
  "当前阶段缺少问题身份",
];

const port = 9351;
const profile = fs.mkdtempSync(
  os.tmpdir() + path.sep + "questionverse-phase-five-regression-",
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
  const treaResponse = await fetch(
    `${baseUrl}/api/trea-journey?${identity}`,
    { cache: "no-store" },
  );
  assert.equal(treaResponse.status, 200);
  const treaPayload = await treaResponse.json();
  assert.equal(treaPayload.ok, true);
  assert.ok(Array.isArray(treaPayload.topic?.sourceIds));

  const target = await getTarget();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  const waiters = new Map();
  const runtimeErrors = [];
  const consoleErrors = [];
  let commandId = 0;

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
    waiters.get(payload.method)?.(payload.params);
  };

  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error("无法连接浏览器调试会话"));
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
      await sleep(100);
    }
    throw new Error(`等待条件超时：${expression}`);
  }

  async function inspectRoute(route) {
    const url = new URL(route.path, baseUrl).toString();
    await navigate(url);
    await waitFor(`document.readyState === "complete"`);
    if (route.iframe) {
      await waitFor(`document.querySelectorAll("iframe").length > 0`);
    }
    await sleep(route.iframe ? 1200 : 500);
    return evaluate(`(() => {
      const root = document.documentElement;
      const frames = [...document.querySelectorAll("iframe")].map((frame) => {
        try {
          const frameRoot = frame.contentDocument?.documentElement;
          return {
            present: Boolean(frameRoot),
            overflow: frameRoot
              ? frameRoot.scrollWidth - frameRoot.clientWidth
              : null,
          };
        } catch (error) {
          return {
            present: false,
            overflow: null,
            error: String(error),
          };
        }
      });
      return {
        url: location.href,
        title: document.title,
        bodyLength: document.body?.innerText?.trim().length ?? 0,
        bodyText: document.body?.innerText?.slice(0, 2500) ?? "",
        overflow: root.scrollWidth - root.clientWidth,
        frames,
      };
    })()`);
  }

  const results = [];
  for (const viewport of [
    { label: "1440x900", width: 1440, height: 900, mobile: false },
    { label: "390x844", width: 390, height: 844, mobile: true },
  ]) {
    await send("Emulation.setDeviceMetricsOverride", {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 1,
      mobile: viewport.mobile,
    });
    for (const route of routes) {
      const state = await inspectRoute(route);
      assert.ok(state.bodyLength > 20, `${route.name}: 页面正文为空`);
      assert.equal(
        errorMarkers.some((marker) => state.bodyText.includes(marker)),
        false,
        `${route.name}: 出现错误页文案`,
      );
      assert.ok(
        state.overflow <= 1,
        `${route.name} ${viewport.label}: 页面横向溢出 ${state.overflow}`,
      );
      if (route.iframe) {
        assert.ok(state.frames.length > 0, `${route.name}: 缺少 iframe`);
        for (const frame of state.frames) {
          assert.equal(frame.present, true, `${route.name}: iframe 文档不可读`);
          assert.ok(
            frame.overflow <= 1,
            `${route.name} ${viewport.label}: iframe 横向溢出 ${frame.overflow}`,
          );
        }
      }
      results.push({
        name: route.name,
        viewport: viewport.label,
        title: state.title,
        overflow: state.overflow,
        frames: state.frames,
      });
    }
  }

  assert.deepEqual(runtimeErrors, []);
  assert.deepEqual(consoleErrors, []);
  console.log(
    JSON.stringify(
      {
        result: "phase five regression checks passed",
        treaJourney: {
          status: treaResponse.status,
          sourceCount: treaPayload.topic.sourceIds.length,
        },
        routes: results,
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
