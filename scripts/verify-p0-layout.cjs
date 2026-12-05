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
assert.ok(chromePath, "未找到可用于布局验收的 Chrome 或 Edge");

const baseUrl =
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3001";
const question =
  "大学毕业后应该考研还是直接工作";
const questionId = "e677e735-7e54-4d1a-ad79-3240bdb4d5fe";
const port = 9332;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "questionverse-layout-"));
const shotsDir = path.join(process.cwd(), "shots");
fs.mkdirSync(shotsDir, { recursive: true });

const browser = spawn(
  chromePath,
  [
    "--headless=new",
    "--no-first-run",
    "--no-default-browser-check",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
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
      // Chrome starts its debugging endpoint asynchronously.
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
  let id = 0;

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const commandId = ++id;
      pending.set(commandId, { resolve, reject });
      socket.send(JSON.stringify({ id: commandId, method, params }));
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
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  }

  async function capture(name, stage, width, height, mobile) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
    });
    const loaded = new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`页面加载超时：${name}`)),
        30_000,
      );
      waiters.set("Page.loadEventFired", () => {
        clearTimeout(timer);
        resolve();
      });
    });
    await send("Page.navigate", {
      url:
        `${baseUrl}/trea-runtime/journey-stage-runtime/${stage}` +
        `?q=${encodeURIComponent(question)}&questionId=${questionId}`,
    });
    await loaded;
    await sleep(4_500);

    const metrics = await evaluate(`(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      canvasWidth: document.querySelector("canvas")?.width || 0,
      canvasHeight: document.querySelector("canvas")?.height || 0,
      nodeLabels: document.querySelectorAll(".node-label").length,
      bootFailed: document.body.innerText.includes("暂时无法建立本次探索"),
      text: document.body.innerText.slice(0, 1200)
    }))()`);

    assert.equal(metrics.bootFailed, false);
    assert.ok(metrics.canvasWidth > 0 && metrics.canvasHeight > 0);
    assert.ok(metrics.scrollWidth <= metrics.width + 1);
    if (stage.includes("04-origin")) assert.ok(metrics.nodeLabels > 0);
    if (stage.includes("06-archive")) {
      assert.ok(metrics.text.includes("最初的问题"));
    }

    const screenshot = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    const output = path.join(shotsDir, `${name}.png`);
    fs.writeFileSync(output, Buffer.from(screenshot.data, "base64"));
    return {
      name,
      output,
      viewport: `${width}x${height}`,
      scrollWidth: metrics.scrollWidth,
      canvas: `${metrics.canvasWidth}x${metrics.canvasHeight}`,
      nodeLabels: metrics.nodeLabels,
    };
  }

  const results = [];
  results.push(
    await capture(
      "p0-review3-factors-desktop",
      "04-origin.html",
      1440,
      900,
      false,
    ),
  );
  results.push(
    await capture(
      "p0-review3-factors-mobile",
      "04-origin.html",
      390,
      844,
      true,
    ),
  );
  results.push(
    await capture(
      "p0-review3-archive-desktop",
      "06-archive.html",
      1440,
      900,
      false,
    ),
  );
  results.push(
    await capture(
      "p0-review3-archive-mobile",
      "06-archive.html",
      390,
      844,
      true,
    ),
  );

  socket.close();
  console.log(JSON.stringify({ result: "P0 layout checks passed", results }));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    browser.kill();
    await sleep(300);
    const tempRoot = path.resolve(os.tmpdir());
    const resolvedProfile = path.resolve(profile);
    if (
      resolvedProfile.startsWith(`${tempRoot}${path.sep}`) &&
      path.basename(resolvedProfile).startsWith("questionverse-layout-")
    ) {
      fs.rmSync(resolvedProfile, { recursive: true, force: true });
    }
  });
