/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const Module = require("node:module");
const os = require("node:os");
const path = require("node:path");
const ts = require("typescript");
const { createClient } = require("@supabase/supabase-js");

require.extensions[".ts"] = function loadTypeScript(module, filename) {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: filename,
  });
  module._compile(output.outputText, filename);
};

const originalLoad = Module._load;
Module._load = function loadWithServerOnly(request, parent, isMain) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, parent, isMain);
};

function loadLocalEnvironment() {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return;
  }
  const envPath = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match || process.env[match[1]]) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[match[1]] = value;
  }
}

loadLocalEnvironment();

const { topics } = require(path.join(
  __dirname,
  "..",
  "lib",
  "topic-catalog.ts",
));
const {
  findStoredQuestion,
} = require(path.join(__dirname, "..", "lib", "question-service.ts"));

const baseUrl =
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3001";
const chromePaths = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);
const chromePath = chromePaths.find((candidate) => fs.existsSync(candidate));
assert.ok(chromePath, "未找到可用于验收的 Chrome 或 Edge");

const chromePort = 9334;
const profile = fs.mkdtempSync(
  path.join(os.tmpdir(), "questionverse-topic-catalog-"),
);
const shotsDir = path.join(process.cwd(), "shots", "topic-catalog");
fs.mkdirSync(shotsDir, { recursive: true });

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getTarget() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(
        `http://127.0.0.1:${chromePort}/json/list`,
      );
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

async function checkAllDetailRoutes() {
  const routes = topics.flatMap((topic) =>
    topic.questions.map((item) => ({
      title: item.title,
      href: item.href,
    })),
  );
  const failures = [];

  for (let offset = 0; offset < routes.length; offset += 6) {
    const batch = routes.slice(offset, offset + 6);
    await Promise.all(
      batch.map(async (route) => {
        try {
          const response = await fetch(`${baseUrl}${route.href}`);
          const body = await response.text();
          const requiresOrientation = route.href.startsWith("/explore?");
          if (
            response.status !== 200 ||
            (requiresOrientation &&
              !body.includes("live-topic-orientation"))
          ) {
            failures.push({
              title: route.title,
              href: route.href,
              status: response.status,
              hasOrientation: body.includes("live-topic-orientation"),
            });
          }
        } catch (error) {
          failures.push({
            title: route.title,
            href: route.href,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }),
    );
  }

  assert.deepEqual(failures, [], "存在无法打开或缺少策展入口的详情链接");
  return routes.length;
}

async function main() {
  const routeCount = await checkAllDetailRoutes();
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.ok(url && key, "需要 Supabase 服务端环境变量");
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const browser = spawn(
    chromePath,
    [
      "--headless=new",
      "--no-first-run",
      "--no-default-browser-check",
      "--enable-unsafe-swiftshader",
      "--use-angle=swiftshader",
      `--remote-debugging-port=${chromePort}`,
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { stdio: "ignore", windowsHide: true },
  );

  try {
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
      if (result.exceptionDetails) {
        throw new Error(
          result.exceptionDetails.exception?.description ||
            result.exceptionDetails.text,
        );
      }
      return result.result.value;
    }

    async function navigate(urlValue) {
      const loaded = new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`页面加载超时：${urlValue}`)),
          30_000,
        );
        waiters.set("Page.loadEventFired", () => {
          clearTimeout(timer);
          resolve();
        });
      });
      await send("Page.navigate", { url: urlValue });
      await loaded;
    }

    async function waitFor(expression, timeout = 20_000) {
      const startedAt = Date.now();
      while (Date.now() - startedAt < timeout) {
        if (await evaluate(`Boolean(${expression})`)) return;
        await sleep(200);
      }
      throw new Error(`等待页面条件超时：${expression}`);
    }

    async function setViewport(width, height, mobile) {
      await send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile,
      });
    }

    async function screenshot(name) {
      const result = await send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
      });
      const file = path.join(shotsDir, `${name}.png`);
      fs.writeFileSync(file, Buffer.from(result.data, "base64"));
      return file;
    }

    const results = [];

    await setViewport(1440, 900, false);
    await navigate(baseUrl);
    await waitFor("document.querySelectorAll('.hall-portal').length >= 7");
    const home = await evaluate(`(() => [...document.querySelectorAll('.hall-portal')]
      .map((item) => ({
        id: item.getAttribute('data-door-id'),
        href: new URL(item.href).pathname,
        label: item.getAttribute('aria-label'),
      })))()`);
    const expectedHomeThemes = [
      ["science-world", "/topic/science-world"],
      ["education-growth", "/topic/education-growth"],
      ["culture-entertainment", "/topic/culture-entertainment"],
      ["society-relationship", "/topic/society-relationship"],
      ["life-consumption", "/topic/life-consumption"],
      ["tech-career", "/topic/tech-career"],
    ];
    for (const [doorId, href] of expectedHomeThemes) {
      assert.ok(
        home.some((door) => door.id === doorId && door.href === href),
        `首页缺少主题入口：${doorId}`,
      );
    }

    for (const topic of topics) {
      await setViewport(1440, 900, false);
      await navigate(`${baseUrl}/topic/${topic.slug}`);
      await waitFor(
        "document.querySelectorAll('.topic-world-question-index > a').length === 12",
      );
      await sleep(700);

      const desktop = await evaluate(`(() => {
        const cards = [...document.querySelectorAll('.topic-world-question-index > a')];
        const mapNodes = [...document.querySelectorAll('.topic-map-node')];
        return {
          heading: document.querySelector('.topic-world-copy h1')?.textContent?.trim(),
          cards: cards.length,
          mapNodes: mapNodes.length,
          uniqueLinks: new Set(cards.map((item) => item.href)).size,
          generatedCovers: document.querySelectorAll('img[src*="/topics/"]').length,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          focusTitle: document.querySelector('.topic-focus-panel h3')?.textContent?.trim(),
          ariaPressed: mapNodes.filter((item) => item.getAttribute('aria-pressed') === 'true').length,
        };
      })()`);

      assert.equal(desktop.heading, topic.title);
      assert.equal(desktop.cards, 12);
      assert.equal(desktop.mapNodes, 12);
      assert.equal(desktop.uniqueLinks, 12);
      assert.equal(desktop.generatedCovers, 0);
      assert.equal(desktop.ariaPressed, 1);
      assert.ok(desktop.scrollWidth <= desktop.innerWidth + 1);

      await evaluate(
        "document.querySelectorAll('.topic-map-node')[11].click()",
      );
      await sleep(250);
      const selected = await evaluate(`(() => ({
        title: document.querySelector('.topic-focus-panel h3')?.textContent?.trim(),
        pressedIndex: [...document.querySelectorAll('.topic-map-node')]
          .findIndex((item) => item.getAttribute('aria-pressed') === 'true'),
        tags: document.querySelectorAll('.topic-focus-panel .topic-tag-list > span').length,
        angles: document.querySelectorAll('.topic-focus-panel .topic-focus-angles li').length,
      }))()`);
      assert.equal(selected.title, topic.questions[11].title);
      assert.equal(selected.pressedIndex, 11);
      assert.equal(selected.tags, 3);
      assert.equal(selected.angles, 3);

      await evaluate(`(() => {
        const workspace = document.querySelector('.topic-map-workspace');
        if (!workspace) return;
        const top = workspace.getBoundingClientRect().top + window.scrollY - 96;
        window.scrollTo({ top, behavior: 'instant' });
      })()`);
      await sleep(800);
      const mapShot = await screenshot(`map-${topic.slug}`);
      const topicShot = await screenshot(`desktop-${topic.slug}`);

      await setViewport(390, 844, true);
      await navigate(`${baseUrl}/topic/${topic.slug}`);
      await waitFor(
        "document.querySelectorAll('.topic-world-question-index > a').length === 12",
      );
      const mobile = await evaluate(`(() => ({
        cards: document.querySelectorAll('.topic-world-question-index > a').length,
        mapNodes: document.querySelectorAll('.topic-map-node').length,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))()`);
      assert.equal(mobile.cards, 12);
      assert.equal(mobile.mapNodes, 12);
      assert.ok(mobile.scrollWidth <= mobile.innerWidth + 1);
      const mobileShot = await screenshot(`mobile-${topic.slug}`);

      const firstQuestion =
        topic.questions.find((item) => item.href.startsWith("/explore?")) ??
        topic.questions[0];
      const stored = await findStoredQuestion(supabase, {
        q: firstQuestion.title,
      });
      assert.ok(stored, `数据库中缺少“${firstQuestion.title}”`);

      await setViewport(1440, 900, false);
      await navigate(`${baseUrl}${firstQuestion.href}`);
      await waitFor("document.querySelector('.live-topic-orientation')");
      await waitFor(
        "document.querySelector('.live-result-heading, .live-search-error')",
        45_000,
      );

      const detail = await evaluate(`(() => ({
        heading: document.querySelector('.live-topic-orientation h2')?.textContent?.trim(),
        tags: document.querySelectorAll('.live-topic-orientation-meta > b').length,
        angles: document.querySelectorAll('.live-topic-orientation-angles li').length,
        sources: document.querySelectorAll('.live-source-card').length,
        sourceLinks: document.querySelectorAll('.live-source-card a[href*="zhihu.com"]').length,
        errorCode: document.querySelector('.live-search-error .error-code')?.textContent?.trim() || null,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))()`);

      assert.equal(detail.heading, firstQuestion.title);
      assert.equal(detail.tags, 3);
      assert.equal(detail.angles, 3);
      assert.equal(detail.errorCode, null);
      assert.ok(detail.sources >= 1);
      assert.equal(detail.sourceLinks, detail.sources);
      assert.ok(detail.scrollWidth <= detail.innerWidth + 1);

      const detailShot = await screenshot(`detail-${topic.slug}`);

      const overviewUrl =
        `${baseUrl}/overview?q=${encodeURIComponent(firstQuestion.title)}` +
        `&questionId=${encodeURIComponent(stored.id)}`;
      await navigate(overviewUrl);
      await waitFor("document.querySelector('.viewpoint-overview')");
      await sleep(800);
      const overview = await evaluate(`(() => ({
        stageLinks: document.querySelectorAll('.journey-progress a').length,
        activeStage: document.querySelector('.journey-progress a.is-active')?.textContent?.trim(),
        questionContext: document.querySelector('.journey-context strong')?.textContent?.trim(),
        text: document.body.innerText.slice(0, 500),
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))()`);
      assert.equal(overview.stageLinks, 6);
      assert.ok(overview.activeStage?.includes("观点速览"));
      assert.equal(
        overview.questionContext
          ?.normalize("NFKC")
          .replace(/[\s,，?？!！。]+/gu, ""),
        firstQuestion.title
          .normalize("NFKC")
          .replace(/[\s,，?？!！。]+/gu, ""),
      );
      assert.ok(overview.scrollWidth <= overview.innerWidth + 1);

      const stageLinks = await evaluate(
        "[...document.querySelectorAll('.journey-progress a')].map((item) => item.href)",
      );
      assert.equal(stageLinks.length, 6);
      const stageResponses = await Promise.all(
        stageLinks.map(async (href) => {
          const response = await fetch(href);
          return {
            href,
            status: response.status,
            preservesQuestionId: new URL(href).searchParams.get("questionId") === stored.id,
          };
        }),
      );
      assert.deepEqual(
        stageResponses.map((item) => item.status),
        [200, 200, 200, 200, 200, 200],
      );
      assert.equal(
        stageResponses.every((item) => item.preservesQuestionId),
        true,
      );

      results.push({
        topic: topic.title,
        slug: topic.slug,
        questions: 12,
        questionId: stored.id,
        sources: detail.sources,
        mapShot,
        desktopShot: topicShot,
        mobileShot,
        detailShot,
      });
    }

    socket.close();
    console.log(
      JSON.stringify(
        {
          result: "Topic catalog browser checks passed",
          homeDoorCount: home.length,
          routeCount,
          results,
        },
        null,
        2,
      ),
    );
  } finally {
    browser.kill();
    await sleep(300);
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
