/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const baseUrl =
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3011";
const assetDir = path.join(
  process.cwd(),
  "public",
  "celestial",
  "planets",
);
const newAssets = [
  "amber-crater",
  "amethyst-cloud",
  "aqua-turquoise",
  "azure-rings",
  "blue-rose-cloud",
  "blush-cloud",
  "earth-gold-rings",
  "ember-crystal",
  "emerald-gold",
  "glacial-swirl",
  "glacier-rings",
  "ice-mist",
  "ivory-halo",
  "jupiter-bands",
  "moonstone-rings",
  "nebula-shard",
  "opal-rings",
  "pastel-rings",
  "pearl-gold-rings",
  "rose-aurora-rings",
  "rose-quartz",
  "violet-rings",
  "copper-swirl",
  "lavender-mist",
  "solar-molten",
  "seafoam-cloud",
  "peach-bands",
  "aurora-current",
  "jade-rings",
  "rose-flare",
  "rust-moon",
  "earth-blue",
  "mars-dust",
  "banded-giant",
  "classic-saturn",
  "cream-world",
  "cyan-world",
  "cobalt-world",
  "mineral-bands",
  "molten-craters",
  "frost-cloud",
  "lilac-rings",
  "lavender-cloud",
  "deep-ocean",
];
const oldAssets = [
  "earth-atlas",
  "earth-nebula",
  "gold-orbit",
  "gold-vortex",
  "ice-orbit",
  "jupiter-aurora",
  "jupiter-marble",
  "mercury-mosaic",
  "pale-halo",
  "rose-rings",
  "saturn-classic",
  "saturn-gold",
  "stardust-saturn",
  "venus",
];
const topics = [
  "science-world",
  "culture-entertainment",
  "tech-career",
  "society-relationship",
  "life-consumption",
  "education-growth",
];

const presentFiles = fs
  .readdirSync(assetDir)
  .filter((name) => name.endsWith(".png"))
  .sort();
const presentWebpFiles = fs
  .readdirSync(assetDir)
  .filter((name) => name.endsWith(".webp"))
  .sort();
assert.deepEqual(
  presentFiles,
  newAssets.map((name) => `${name}.png`).sort(),
    "星球成品目录必须只包含 44 张新素材",
);
assert.deepEqual(
  presentWebpFiles,
  newAssets.map((name) => `${name}.webp`).sort(),
  "星球 WebP 目录必须只包含 44 张新素材",
);
for (const name of oldAssets) {
  assert.equal(
    fs.existsSync(path.join(assetDir, `${name}.png`)),
    false,
    `旧星球仍存在: ${name}`,
  );
  assert.equal(
    fs.existsSync(path.join(assetDir, `${name}.webp`)),
    false,
    `旧星球 WebP 仍存在: ${name}`,
  );
}

const chromePaths = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);
const chromePath = chromePaths.find((candidate) => fs.existsSync(candidate));
assert.ok(chromePath, "未找到可用于验收的 Chrome 或 Edge");

const port = 9345;
const profile = fs.mkdtempSync(os.tmpdir() + path.sep + "questionverse-planets-");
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
  const assetChecks = [];
  for (const name of newAssets) {
    const response = await fetch(
      `${baseUrl}/celestial/planets/${name}.webp`,
      { cache: "no-store" },
    );
    assetChecks.push({ name, status: response.status });
    assert.equal(response.status, 200, `星球资源无法访问: ${name}`);
  }

  const target = await getTarget();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  const waiters = new Map();
  const runtimeErrors = [];
  const failedResources = [];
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
    if (payload.method === "Network.loadingFailed") {
      failedResources.push(payload.params);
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
    await sleep(650);
  }

  async function waitFor(expression, timeoutMs = 15_000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (await evaluate(expression)) return;
      await sleep(120);
    }
    throw new Error(`等待条件超时: ${expression}`);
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

  async function setViewport(width, height, mobile) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
    });
  }

  async function planetImages() {
    return evaluate(`(() => ({
      images: [...document.querySelectorAll(
        ".sky-planet img, .topic-instrument-planet img, .topic-map-hub-planet img, .topic-map-node-planet img, .topic-world-index-planet img"
      )].map((image) => ({
        src: decodeURIComponent(image.currentSrc || image.src),
        complete: image.complete,
        naturalWidth: image.naturalWidth,
      })),
      overflow: document.documentElement.scrollWidth - innerWidth,
    }))()`);
  }

  const screenshots = [];
  for (const [width, height, mobile] of [
    [1440, 900, false],
    [390, 844, true],
  ]) {
    await setViewport(width, height, mobile);
    await navigate(`${baseUrl}/`);
    await waitFor(
      `[...document.querySelectorAll(".sky-planet img")].length === 2`,
    );
    await waitFor(
      `[...document.querySelectorAll(".sky-planet img")].every((image) => image.complete && image.naturalWidth > 0)`,
    );
    const home = await planetImages();
    assert.equal(home.images.length, 2);
    assert.ok(home.overflow <= 1);
    assert.ok(
      home.images.some((image) =>
        image.src.includes("pearl-gold-rings.webp"),
      ),
    );
    assert.ok(
      home.images.some((image) =>
        image.src.includes("earth-gold-rings.webp"),
      ),
    );
    screenshots.push(
      await screenshot(`planets-home-${width}.png`),
    );
  }

  for (const [width, height, mobile] of [
    [1440, 900, false],
    [390, 844, true],
  ]) {
    await setViewport(width, height, mobile);
    for (const slug of topics) {
      await navigate(`${baseUrl}/topic/${slug}`);
      await waitFor(
        `document.querySelectorAll(".topic-map-node-planet img").length > 0`,
      );
      await evaluate(
        `window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" })`,
      );
      await sleep(350);
      await waitFor(
        `[...document.querySelectorAll(
          ".topic-instrument-planet img, .topic-map-hub-planet img, .topic-map-node-planet img, .topic-world-index-planet img"
        )].every((image) => image.complete && image.naturalWidth > 0)`,
        30_000,
      );
      await evaluate(`window.scrollTo({ top: 0, behavior: "instant" })`);
      await sleep(250);
      const result = await planetImages();
      const nodeSources = await evaluate(`[
        ...document.querySelectorAll(".topic-map-node-planet img")
      ].map((image) => decodeURIComponent(image.currentSrc || image.src))`);
      const hubSource = await evaluate(
        `decodeURIComponent(document.querySelector(".topic-map-hub-planet img").currentSrc || document.querySelector(".topic-map-hub-planet img").src)`,
      );
      assert.ok(
        result.overflow <= 1,
        `${slug} ${width}px 出现横向溢出`,
      );
      assert.ok(result.images.length >= 26);
      assert.equal(nodeSources.length, 12);
      assert.equal(
        new Set(nodeSources).size,
        12,
        `${slug} ${width}px 问题节点出现重复星球`,
      );
      assert.equal(
        nodeSources.includes(hubSource),
        false,
        `${slug} ${width}px 中心星球与问题节点重复`,
      );
      for (const image of result.images) {
        const decoded = image.src.toLowerCase();
        assert.equal(
          oldAssets.some((oldName) => decoded.includes(`/${oldName}.png`)),
          false,
          `${slug} 仍在请求旧星球 ${image.src}`,
        );
        assert.ok(image.naturalWidth > 0);
      }
      if (slug === "science-world") {
        screenshots.push(
          await screenshot(`planets-topic-${width}.png`),
        );
      }
    }
  }

  const planetFailures = failedResources.filter((failure) =>
    String(failure.errorText ?? "").length > 0,
  );
  assert.deepEqual(runtimeErrors, []);
  assert.equal(
    failedResources.some((failure) =>
      String(failure.blockedReason ?? "").includes("inspector"),
    ),
    false,
  );

  console.log(
    JSON.stringify(
      {
        result: "planet replacement checks passed",
        newAssetCount: newAssets.length,
        oldAssetCount: oldAssets.length,
        assetChecks,
        topicsChecked: topics.length * 2,
        viewports: ["1440x900", "390x844"],
        runtimeErrors,
        failedResourceCount: planetFailures.length,
        screenshots,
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
