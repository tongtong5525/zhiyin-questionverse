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
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3000";
const port = 9338;
const profile = fs.mkdtempSync(os.tmpdir() + path.sep + "questionverse-gold-");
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
      throw new Error(result.exceptionDetails.text);
    }
    return result.result.value;
  }

  async function navigate(url) {
    const loaded = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("页面加载超时")), 30_000);
      waiters.set("Page.loadEventFired", () => {
        clearTimeout(timer);
        resolve();
      });
    });
    await send("Page.navigate", { url });
    await loaded;
    await sleep(900);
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
  await navigate(`${baseUrl}/`);

  const initial = await evaluate(`(() => {
    const titles = document.querySelectorAll(".golden-title");
    const title = titles[0];
    const style = getComputedStyle(title);
    const rect = title.getBoundingClientRect();
    return {
      count: titles.length,
      text: title.textContent.replace(/\\s+/g, " ").trim(),
      backgroundImage: style.backgroundImage,
      backgroundSize: style.backgroundSize,
      backgroundPosition: style.backgroundPosition,
      backgroundClip: style.backgroundClip,
      webkitBackgroundClip: style.webkitBackgroundClip,
      webkitTextFillColor: style.webkitTextFillColor,
      animationName: style.animationName,
      animationDuration: style.animationDuration,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      left: rect.left,
      right: rect.right,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
    };
  })()`);

  assert.equal(initial.count, 1, "金色流光只能应用在首页主标题");
  assert.ok(initial.text.includes("世界有无数扇门"));
  assert.ok(initial.backgroundImage.includes("linear-gradient"));
  assert.ok(initial.backgroundImage.includes("rgb(255, 243, 218)"));
  assert.ok(initial.backgroundImage.includes("rgb(227, 199, 137)"));
  assert.ok(initial.backgroundImage.includes("rgb(179, 157, 112)"));
  assert.ok(initial.backgroundImage.includes("rgba(255, 255, 248, 0.82)"));
  assert.equal(initial.backgroundSize, "200% 200%, 200% 200%");
  assert.ok(
    initial.backgroundClip
      .split(",")
      .every((value) => value.trim() === "text"),
    "文字背景裁切未生效",
  );
  assert.equal(initial.animationName, "golden-shine");
  assert.equal(initial.animationDuration, "6s");
  assert.equal(initial.fontSize, "68px");
  assert.equal(initial.fontWeight, "700");
  assert.ok(initial.scrollWidth <= initial.innerWidth + 1);

  await sleep(900);
  const movedPosition = await evaluate(
    `getComputedStyle(document.querySelector(".golden-title")).backgroundPosition`,
  );
  assert.notEqual(
    movedPosition,
    initial.backgroundPosition,
    "金色流光没有实际移动",
  );

  const desktop = await screenshot("home-golden-title-1440.png");

  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await sleep(300);
  const mobile = await evaluate(`(() => {
    const title = document.querySelector(".golden-title");
    const rect = title.getBoundingClientRect();
    return {
      fontSize: getComputedStyle(title).fontSize,
      left: rect.left,
      right: rect.right,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
    };
  })()`);
  assert.equal(mobile.fontSize, "38px");
  assert.ok(mobile.left >= 0 && mobile.right <= mobile.innerWidth + 1);
  assert.ok(mobile.scrollWidth <= mobile.innerWidth + 1);
  const mobileShot = await screenshot("home-golden-title-390.png");

  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  const reducedMotion = await evaluate(
    `getComputedStyle(document.querySelector(".golden-title")).animationName`,
  );
  assert.equal(reducedMotion, "none");

  await send("Emulation.setEmulatedMedia", { features: [] });
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate(`${baseUrl}/hot`);
  const nonHomeCount = await evaluate(
    `document.querySelectorAll(".golden-title").length`,
  );
  assert.equal(nonHomeCount, 0, "其他页面标题不应应用金色流光");

  console.log(
    JSON.stringify({
      result: "home golden title checks passed",
      initial,
      movedPosition,
      mobile,
      screenshots: [desktop, mobileShot],
    }),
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
