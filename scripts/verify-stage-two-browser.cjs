/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const baseUrl =
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3002";
const chromePaths = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);
const chromePath = chromePaths.find((candidate) => fs.existsSync(candidate));
assert.ok(chromePath, "未找到可用于验收的 Chrome 或 Edge");

const debugPort = 9332;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "questionverse-stage2-"));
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
  let responseInterceptor = null;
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
    if (payload.method === "Fetch.requestPaused" && responseInterceptor) {
      void responseInterceptor(payload.params);
    }
    eventWaiters.get(payload.method)?.(payload.params);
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
    const loaded = waitForEvent("Page.loadEventFired");
    await send("Page.navigate", { url });
    await loaded;
    await sleep(550);
  }

  async function waitForValue(
    expression,
    predicate,
    message,
    timeoutMs = 75_000,
  ) {
    const deadline = Date.now() + timeoutMs;
    let value;
    while (Date.now() < deadline) {
      value = await evaluate(expression);
      if (predicate(value)) return value;
      await sleep(400);
    }
    throw new Error(`${message}；最后状态：${JSON.stringify(value)}`);
  }

  async function frameValue(frameSelector, code) {
    return evaluate(`(() => {
      const frame = document.querySelector(${JSON.stringify(frameSelector)});
      const doc = frame && frame.contentDocument;
      if (!doc) return null;
      ${code}
    })()`);
  }

  async function waitForFrame(
    frameSelector,
    code,
    predicate,
    message,
    timeoutMs = 75_000,
  ) {
    const deadline = Date.now() + timeoutMs;
    let value;
    while (Date.now() < deadline) {
      value = await frameValue(frameSelector, code);
      if (predicate(value)) return value;
      await sleep(450);
    }
    throw new Error(`${message}；最后状态：${JSON.stringify(value)}`);
  }

  async function capture(fileName) {
    const result = await send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
    });
    fs.writeFileSync(
      path.join(__dirname, "..", "shots", fileName),
      Buffer.from(result.data, "base64"),
    );
  }

  function assertNoRenderedAnomalies(label, value) {
    assert.ok(
      !/undefined|null|NaN|\[object Object\]/.test(value),
      `${label} 出现异常占位文本：${value}`,
    );
  }

  async function verifyRetiredEpochUrls() {
    const files = [
      "scene-1-time.html",
      "scene-2-voices.html",
      "scene-3-archive.html",
      "scene-4-blank.html",
    ];
    const variants = [];
    for (const prefix of ["/trea-runtime/epoch-echo", "/trea/epoch-echo"]) {
      for (const file of files) {
        variants.push(`${prefix}/${file}`);
      }
    }
    variants.push(
      "/trea/epoch-echo/%73cene-1-time.html",
      "/trea-runtime/epoch-echo/%73cene-1-time.html",
      "/trea/epoch-echo/scene%2D2-voices.html",
      "/trea-runtime/epoch-echo/scene%2D2-voices.html",
      "/trea/epoch-echo/SCENE-3-ARCHIVE.HTML",
      "/trea-runtime/epoch-echo/SCENE-4-BLANK.HTML",
      "/trea/epoch-echo/scene-1-time.html?probe=1",
      "/trea-runtime/epoch-echo/scene-2-voices.html?probe=1",
      "/trea/epoch-echo/%2573cene-2-voices.html",
      "/trea-runtime/epoch-echo/%252573cene-3-archive.html",
      "/trea/epoch-echo/guard/%2e%2e/scene-4-blank.html",
      "/trea-runtime/epoch-echo/guard/%252e%252e/scene-1-time.html",
      "/trea/epoch-echo/guard%5C..%5Cscene-2-voices.html",
      "/trea-runtime/epoch-echo//guard///%2e%2e//scene-3-archive.html",
    );

    const checked = [];
    for (const variant of variants) {
        const response = await fetch(`${baseUrl}${variant}`);
        const body = await response.text();
        assert.notEqual(response.status, 200, `${variant} 仍可运行`);
        for (const forbidden of [
          "藏经洞",
          "王圆箓",
          "斯坦因",
          "伯希和",
          "<script",
        ]) {
          assert.ok(
            !body.includes(forbidden),
            `${variant} 仍包含旧主题或脚本：${forbidden}`,
          );
        }
        checked.push({ path: variant, status: response.status });
    }

    for (const file of [
      "scene-1-time-v2.html",
      "scene-2-voices-v2.html",
      "scene-3-archive-v2.html",
      "scene-4-blank-v2.html",
    ]) {
      const response = await fetch(
        `${baseUrl}/trea-runtime/epoch-echo/${file}?review=1`,
      );
      assert.equal(response.status, 200, `正式 v2 被误伤：${file}`);
      const body = await response.text();
      assert.ok(body.includes("epoch-safe.js"));
      assert.ok(!body.includes("藏经洞"));
    }

    for (const encoded of [
      "/trea/epoch-echo/%73cene-1-time.html?browser=1",
      "/trea-runtime/epoch-echo/SCENE-1-TIME.HTML",
      "/trea/epoch-echo/guard/%2e%2e/scene-4-blank.html",
    ]) {
      await navigate(`${baseUrl}${encoded}`);
      const state = await evaluate(`({
        body: document.body.innerText,
        nodes: document.querySelectorAll(".rnode").length,
        scripts: document.scripts.length
      })`);
      assert.equal(state.nodes, 0);
      assert.ok(!state.body.includes("藏经洞"));
      assert.ok(!/斯坦因|伯希和/.test(state.body));
      assert.equal(state.scripts, 0);
    }
    return checked;
  }

  async function openOverview(question) {
    await navigate(
      `${baseUrl}/overview?q=${encodeURIComponent(question.query)}` +
        `&questionId=${question.questionId}`,
    );
    await waitForValue(
      `document.body.innerText`,
      (value) =>
        typeof value === "string" &&
        value.includes("主要讨论焦点") &&
        value.includes("共同关注，不等于意见相同"),
      "观点速览没有完成真实来源渲染",
    );
    const state = await evaluate(`({
      focusCount: document.querySelectorAll(".overview-focus-node").length,
      sourceLinks: [...document.querySelectorAll(".overview-reading-sources a")]
        .map((link) => link.href),
      body: document.body.innerText,
      next: document.querySelector(".journey-next")?.href || ""
    })`);
    assert.ok(state.focusCount >= 2, "观点速览没有形成多个讨论焦点");
    assert.ok(state.sourceLinks.length > 0, "观点速览没有来源链接");
    assert.ok(
      state.sourceLinks.every((url) => url.startsWith("https://www.zhihu.com/")),
      "观点速览来源 URL 不是真实知乎链接",
    );
    assert.ok(state.body.includes("来源发布时间"));
    assert.ok(state.body.includes("系统主题归纳"));
    return state;
  }

  async function saveInitial(question, text) {
    await evaluate(`(() => {
      const input = document.querySelector("#overview-initial-input");
      const setter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value"
      ).set;
      setter.call(input, ${JSON.stringify(text)});
      input.dispatchEvent(new Event("input", { bubbles: true }));
      document.querySelector(".overview-initial-form button").click();
      return true;
    })()`);
    const key = `zhiyin-initial-view:id:${question.questionId}`;
    return waitForValue(
      `localStorage.getItem(${JSON.stringify(key)})`,
      (value) => Boolean(value),
      "初始判断没有写入按 questionId 隔离的本地记录",
    );
  }

  async function verifyTimeMachine(question) {
    await navigate(
      `${baseUrl}/question/postgrad-or-job/time-machine` +
        `?q=${encodeURIComponent(question.query)}` +
        `&questionId=${question.questionId}`,
    );
    const count = await waitForFrame(
      'iframe[title^="时光机"]',
      `return doc.querySelectorAll(".source-coordinate-item").length;`,
      (value) => Number(value) > 0,
      "时光机来源时间坐标没有加载",
    );
    const result = await frameValue(
      'iframe[title^="时光机"]',
      `return {
        count: doc.querySelectorAll(".source-coordinate-item").length,
        dates: [...doc.querySelectorAll(".source-coordinate-item small")]
          .map((node) => node.textContent),
        titles: [...doc.querySelectorAll(".source-coordinate-item strong")]
          .map((node) => node.textContent),
        urls: [...doc.querySelectorAll(".source-coordinate-item a")]
          .map((node) => node.href),
        canvas: Boolean(doc.querySelector("canvas#scene")),
        body: doc.body.innerText
      };`,
    );
    assert.ok(result.canvas, "时光机 Three.js 画布缺失");
    assert.ok(result.body.includes("不是事件发生时间"));
    assert.ok(result.dates.every((value) => value.includes("来源发布时间")));
    assert.ok(
      result.dates.every((value) => !value.includes("undefined")),
      "时光机来源日期不得显示 undefined",
    );
    assert.ok(result.titles.every(Boolean));
    assert.ok(result.urls.every((url) => url.startsWith("https://")));
    await frameValue(
      'iframe[title^="时光机"]',
      `doc.querySelector(".source-coordinate-item button").click(); return true;`,
    );
    const selected = await frameValue(
      'iframe[title^="时光机"]',
      `return {
        corner: doc.querySelector(".hud-corner")?.textContent || "",
        glow: doc.documentElement.style.getPropertyValue("--source-glow")
      };`,
    );
    assert.ok(selected.corner.includes("PUBLISHED SOURCE"));
    assert.ok(selected.glow.includes("rgba"));
    return { count, canvas: result.canvas };
  }

  async function verifyEpoch(question) {
    await navigate(
      `${baseUrl}/question/postgrad-or-job/epoch-echo` +
        `?q=${encodeURIComponent(question.query)}` +
        `&questionId=${question.questionId}`,
    );
    const frame = 'iframe[title$="时代回声四场景"]';
    const scene1 = await waitForFrame(
      frame,
      `return (() => {
        const facts = [];
        doc.querySelectorAll(".rnode").forEach((node) => {
          node.click();
          facts.push(...[...doc.querySelectorAll("#pFacts .fact")].map((item) => ({
            label: item.querySelector(".idx")?.textContent || "",
            text: item.querySelector(".tx")?.textContent || ""
          })));
        });
        return {
          nodes: doc.querySelectorAll(".rnode").length,
          date: doc.querySelector("#pDate")?.textContent || "",
          body: doc.body.innerText,
          facts
        };
      })();`,
      (value) => Number(value?.nodes) > 0,
      "时代回声时空现场没有加载真实节点",
    );
    assert.ok(scene1.date.includes("来源发布时间"));
    assert.ok(!scene1.body.includes("敦煌"));
    assert.ok(!scene1.body.includes("完整列表视图"));
    assertNoRenderedAnomalies("时代回声时空现场", scene1.body);
    assert.ok(scene1.facts.length >= scene1.nodes);
    assert.ok(
      scene1.facts.every(
        (fact) => fact.label.trim().length > 0 && fact.text.trim().length > 0,
      ),
      "时空现场每条 facts 都必须有有效标签和正文",
    );
    assert.ok(
      scene1.facts.every(
        (fact) =>
          !/undefined|null|NaN|\[object Object\]/.test(
            `${fact.label} ${fact.text}`,
          ),
      ),
      "时空现场 facts 不得出现异常占位文本",
    );
    if (question.questionId === "e677e735-7e54-4d1a-ad79-3240bdb4d5fe") {
      await capture("stage2-review-epoch-desktop.png");
    }

    await frameValue(
      frame,
      `frame.contentWindow.location.href =
        "/trea-runtime/epoch-echo/scene-2-voices-v2.html" +
        location.search; return true;`,
    );
    const voices = await waitForFrame(
      frame,
      `return {
        count: doc.querySelectorAll(".device").length,
        body: doc.body.innerText
      };`,
      (value) => Number(value?.count) > 0,
      "众声回响没有加载当前问题来源",
    );
    assert.ok(voices.count <= 6);
    assert.ok(!voices.body.includes("敦煌"));
    assertNoRenderedAnomalies("时代回声众声回响", voices.body);
    await frameValue(
      frame,
      `doc.querySelector(".device").click(); return true;`,
    );
    const voiceMeta = await waitForFrame(
      frame,
      `return {
        visible: doc.querySelector(".voice-panel")?.classList.contains("show"),
        meta: doc.querySelector("#vMeta")?.innerText || ""
      };`,
      (value) => Boolean(value?.visible),
      "众声回响来源详情没有打开",
    );
    assert.ok(voiceMeta.meta.includes("来源发布时间"));

    await frameValue(
      frame,
      `frame.contentWindow.location.href =
        "/trea-runtime/epoch-echo/scene-3-archive-v2.html" +
        location.search; return true;`,
    );
    const archives = await waitForFrame(
      frame,
      `return {
        title: doc.querySelector("#lTitle")?.textContent || "",
        body: doc.body.innerText
      };`,
      (value) =>
        Boolean(value?.title) &&
        value.title !== "正在读取当前问题资料",
      "时光档案没有加载当前问题资料",
    );
    assert.ok(!archives.body.includes("敦煌"));
    assert.ok(archives.body.includes("来源发布时间"));
    assertNoRenderedAnomalies("时代回声时光档案", archives.body);

    await frameValue(
      frame,
      `frame.contentWindow.location.href =
        "/trea-runtime/epoch-echo/scene-4-blank-v2.html" +
        location.search; return true;`,
    );
    const gaps = await waitForFrame(
      frame,
      `return {
        count: doc.querySelectorAll(".gap-nav button").length,
        body: doc.body.innerText
      };`,
      (value) => Number(value?.count) > 0,
      "历史留白没有加载当前问题留白",
    );
    assert.ok(gaps.count <= 4);
    assert.ok(!gaps.body.includes("癌症患者"));
    assertNoRenderedAnomalies("时代回声历史留白", gaps.body);
    return {
      scene1Nodes: scene1.nodes,
      voices: voices.count,
      archive: archives.title,
      gaps: gaps.count,
    };
  }

  async function verifyFactors(question) {
    await navigate(
      `${baseUrl}/question/postgrad-or-job/factors` +
        `?q=${encodeURIComponent(question.query)}` +
        `&questionId=${question.questionId}`,
    );
    const frame = ".trea-static-stage-frame";
    const labels = await waitForFrame(
      frame,
      `return doc.querySelectorAll(".node-label").length;`,
      (value) => Number(value) > 0,
      "成因探索没有加载当前问题因素",
    );
    await frameValue(
      frame,
      `doc.querySelector(".node-label").click(); return true;`,
    );
    const detail = await waitForFrame(
      frame,
      `return {
        body: doc.body.innerText,
        canvas: Boolean(doc.querySelector("canvas#stage")),
        urls: [...doc.querySelectorAll("#panelBody .source")]
          .map((node) => node.href)
      };`,
      (value) => value?.body?.includes("证据分层"),
      "成因详情没有显示证据分层",
    );
    assert.ok(detail.body.includes("来源观点"));
    assert.ok(detail.body.includes("系统归纳"));
    assert.ok(detail.body.includes("独立证据"));
    assert.ok(detail.canvas, "成因探索 Three.js 场景缺失");
    assert.ok(detail.urls.every((url) => url.startsWith("https://")));
    return { labels, canvas: detail.canvas };
  }

  async function verifyCollision(question) {
    await navigate(
      `${baseUrl}/question/postgrad-or-job/collision` +
        `?q=${encodeURIComponent(question.query)}` +
        `&questionId=${question.questionId}`,
    );
    const frame = ".trea-static-stage-frame";
    const picker = await waitForFrame(
      frame,
      `return {
        count: doc.querySelectorAll(".slip").length,
        ids: [...doc.querySelectorAll(".slip")].map((node) => node.dataset.id),
        types: [...doc.querySelectorAll(".slip .who span:first-child")]
          .map((node) => node.textContent),
        body: doc.body.innerText,
        canvas: Boolean(doc.querySelector("canvas#stage"))
      };`,
      (value) => Number(value?.count) > 2,
      "观点碰撞没有开放当前问题的全部来源观点",
    );
    assert.ok(picker.canvas, "观点碰撞 Three.js 场景缺失");
    assert.ok(picker.count <= 8);
    assert.ok(picker.types.includes("知乎回答"));
    assert.ok(!picker.body.includes("观点均来自公开文献"));
    await frameValue(
      frame,
      `doc.querySelectorAll(".slip")[0].click(); return true;`,
    );
    await sleep(600);
    await frameValue(
      frame,
      `doc.querySelectorAll(".slip")[1].click(); return true;`,
    );
    await sleep(3_500);
    const compareState = await frameValue(
      frame,
      `return {
        open: doc.querySelector(".compare")?.classList.contains("open"),
        pickedGold: doc.querySelectorAll(".slip.picked-gold").length,
        pickedViolet: doc.querySelectorAll(".slip.picked-violet").length,
        verdict: doc.querySelector("#verdict")?.innerText || "",
        dimButtons: doc.querySelectorAll("#dims .dim-btn").length,
        body: doc.body.innerText
      };`,
    );
    if (!compareState.open) {
      console.error("collision runtime errors", runtimeErrors);
      throw new Error(
        `观点碰撞双选后没有进入比较面板；状态：${JSON.stringify(compareState)}`,
      );
    }
    const selected = await frameValue(
      frame,
      `return {
        pair: JSON.parse(frame.contentWindow.localStorage.getItem(
          "zhiyin.collision-pair:id:${question.questionId}"
        ) || "[]"),
        body: doc.body.innerText,
        names: [...doc.querySelectorAll(".dim-col .who")]
          .map((node) => node.textContent.split(" · ")[0])
      };`,
    );
    assert.equal(selected.pair.length, 2);
    assert.ok(selected.body.includes("知乎回答"));
    assert.ok(selected.body.includes("并未真正冲突") || selected.body.includes("存在真实分歧"));
    assert.equal(selected.names.length, 2);
    return {
      count: picker.count,
      pair: selected.pair,
      names: selected.names,
    };
  }

  async function verifyRethink(question, expected, initialText) {
    await navigate(
      `${baseUrl}/question/postgrad-or-job/rethink` +
        `?q=${encodeURIComponent(question.query)}` +
        `&questionId=${question.questionId}`,
    );
    const body = await waitForFrame(
      ".trea-static-stage-frame",
      `return {
        body: doc.body.innerText,
        canvas: Boolean(doc.querySelector("canvas#stage")),
        comparisons: Object.fromEntries(
          [...doc.querySelectorAll("[data-comparison]")].map((node) => [
            node.dataset.comparison,
            node.innerText
          ])
        )
      };`,
      (value) =>
        value?.body?.includes("共同点与可比较分歧") &&
        value.body.includes("需要继续核验"),
      "重新认识没有读取本次探索结果",
    );
    assert.ok(body.canvas, "重新认识 Three.js 档案场景缺失");
    assert.ok(body.body.includes(`本次实际比较：${expected.first} × ${expected.second}`));
    assert.ok(!body.body.includes("Frey & Osborne"));
    assert.ok(!body.body.includes("Journal of Economic Perspectives"));
    for (const key of ["common", "divide", "evidence", "limits"]) {
      assert.ok(
        body.comparisons[key] &&
          body.comparisons[key].replace(/^[^：]+：/, "").trim().length >= 12,
        `重新认识比较正文为空：${key}`,
      );
      assert.ok(
        !body.comparisons[key].includes("本次没有足够依据归纳"),
        `有实际双选时不应退回资料不足：${key}`,
      );
    }
    assertNoRenderedAnomalies("重新认识比较", JSON.stringify(body.comparisons));
    if (initialText) {
      assert.ok(body.body.includes("你在观点速览留下的初始判断"));
      assert.ok(body.body.includes(initialText));
    } else {
      assert.ok(body.body.includes("本次探索没有记录到你的初始判断"));
      assert.ok(!body.body.includes("你的观点已被改变。"));
    }
    const navigation = await frameValue(
      ".trea-static-stage-frame",
      `return {
        previous: doc.querySelector(".footer [data-prev]")?.getAttribute("href") || "",
        overview: doc.querySelector(".nav .stage-item[data-stage='1']")?.getAttribute("href") || "",
        ends: doc.querySelectorAll("[data-end]").length
      };`,
    );
    assert.ok(navigation.previous.includes("/collision?"));
    assert.ok(navigation.overview.includes("/overview?"));
    assert.ok(navigation.ends >= 1);
    if (initialText) {
      await frameValue(
        ".trea-static-stage-frame",
        `doc.querySelector('[data-comparison="common"]')
          ?.scrollIntoView({ block: "center" }); return true;`,
      );
      await sleep(2_200);
      await capture("stage2-review-rethink-compare-desktop.png");
    }
    return { canvas: body.canvas };
  }

  async function verifyNoSelectionState(question, selectionKey) {
    await evaluate(
      `localStorage.removeItem(${JSON.stringify(selectionKey)}); true`,
    );
    await navigate(
      `${baseUrl}/question/postgrad-or-job/rethink` +
        `?q=${encodeURIComponent(question.query)}` +
        `&questionId=${question.questionId}`,
    );
    const noSelection = await waitForFrame(
      ".trea-static-stage-frame",
      `return {
        empty: doc.querySelector("[data-comparison-empty]")?.innerText || "",
        fallbacks: [...doc.querySelectorAll("[data-comparison-fallback]")]
          .map((node) => node.innerText),
        comparisons: doc.querySelectorAll("[data-comparison]").length,
        body: doc.body.innerText
      };`,
      (value) =>
        Boolean(value?.empty) &&
        value.empty.includes("没有足够依据归纳共同点") &&
        value.empty.includes("没有足够依据归纳可比较分歧"),
      "无选择状态没有明确说明比较资料不足",
    );
    assert.equal(noSelection.comparisons, 0);
    assert.equal(noSelection.fallbacks.length, 4);
    assertNoRenderedAnomalies("重新认识无选择状态", noSelection.body);
    return noSelection.empty;
  }

  async function verifyEmptyFactors(question) {
    await send("Fetch.enable", {
      patterns: [
        {
          urlPattern: "*api/trea-journey*",
          requestStage: "Response",
        },
      ],
    });
    responseInterceptor = async (params) => {
      try {
        const body = await send("Fetch.getResponseBody", {
          requestId: params.requestId,
        });
        const decoded = Buffer.from(body.body, body.base64Encoded ? "base64" : "utf8")
          .toString("utf8");
        const payload = JSON.parse(decoded);
        if (!payload?.ok || !payload.topic) {
          throw new Error("成因反例没有取得 trea-journey 成功载荷");
        }
        payload.topic.factors = [];
        const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
          "base64",
        );
        const headers = (params.responseHeaders || []).filter(
          (header) =>
            !["content-length", "content-encoding", "transfer-encoding"].includes(
              header.name.toLocaleLowerCase("en-US"),
            ),
        );
        headers.push({ name: "Content-Type", value: "application/json" });
        await send("Fetch.fulfillRequest", {
          requestId: params.requestId,
          responseCode: params.responseStatusCode || 200,
          responseHeaders: headers,
          body: encoded,
        });
      } catch (error) {
        runtimeErrors.push(
          `factor interception failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
        await send("Fetch.continueRequest", {
          requestId: params.requestId,
        }).catch(() => {});
      }
    };

    try {
      await send("Emulation.setDeviceMetricsOverride", {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await navigate(
        `${baseUrl}/question/postgrad-or-job/factors` +
          `?q=${encodeURIComponent(question.query)}` +
          `&questionId=${question.questionId}`,
      );
      const state = await waitForFrame(
        ".trea-static-stage-frame",
        `return {
          emptyVisible: Boolean(
            doc.querySelector("#factorEmpty") &&
            !doc.querySelector("#factorEmpty").hidden
          ),
          empty: doc.querySelector("#factorEmpty")?.innerText || "",
          labels: doc.querySelectorAll(".node-label").length,
          count: doc.querySelector("#nodeCount")?.textContent || "",
          body: doc.body.innerText,
          next: doc.querySelector(".footer [data-next]")?.getAttribute("href") || ""
        };`,
        (value) =>
          value?.emptyVisible &&
          value.labels === 0 &&
          value.count.trim() === "00",
        "成因载荷为空时没有进入资料不足状态",
      );
      assert.ok(state.empty.includes("当前来源不足以生成成因节点"));
      assert.ok(!state.body.includes("成因节点 · 05"));
      assert.ok(state.next.includes("/collision?"));
      assert.ok(state.next.includes(question.questionId));
      assertNoRenderedAnomalies("成因空状态", state.body);
      await sleep(1_800);
      await capture("stage2-review-factors-empty-desktop.png");
      await frameValue(
        ".trea-static-stage-frame",
        `doc.querySelector(".footer [data-next]").click(); return true;`,
      );
      await waitForValue(
        "location.href",
        (value) =>
          typeof value === "string" &&
          value.includes("/collision?") &&
          value.includes(question.questionId),
        "成因空状态下的继续按钮不可用",
      );

      await send("Emulation.setDeviceMetricsOverride", {
        width: 390,
        height: 844,
        deviceScaleFactor: 1,
        mobile: true,
      });
      await navigate(
        `${baseUrl}/question/postgrad-or-job/factors` +
          `?q=${encodeURIComponent(question.query)}` +
          `&questionId=${question.questionId}`,
      );
      await waitForFrame(
        ".trea-static-stage-frame",
        `return Boolean(
          doc.querySelector("#factorEmpty") &&
          !doc.querySelector("#factorEmpty").hidden
        );`,
        Boolean,
        "手机端成因空状态没有显示",
      );
      const mobileLayout = await verifyNoHorizontalOverflow(
        "factors-empty-mobile",
      );
      await sleep(1_800);
      await capture("stage2-review-factors-empty-mobile.png");
      return { state, mobileLayout };
    } finally {
      responseInterceptor = null;
      await send("Fetch.disable");
    }
  }

  async function verifyNoHorizontalOverflow(label) {
    const outer = await evaluate(`({
      innerWidth,
      clientWidth: document.documentElement.clientWidth,
      visualWidth: window.visualViewport?.width || null,
      visualScale: window.visualViewport?.scale || null,
      scrollWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth
    })`);
    assert.ok(
      outer.innerWidth <= 391 && outer.clientWidth <= 391,
      `${label} 没有落在 390px 手机布局视口：${JSON.stringify(outer)}`,
    );
    assert.ok(
      Math.max(outer.scrollWidth, outer.bodyWidth) <= outer.innerWidth + 1,
      `${label} 外层出现横向溢出：${JSON.stringify(outer)}`,
    );
    const frameOverflow = await evaluate(`(() => {
      const frame = document.querySelector("iframe");
      if (!frame || !frame.contentDocument) return null;
      return {
        innerWidth: frame.contentWindow.innerWidth,
        scrollWidth: frame.contentDocument.documentElement.scrollWidth,
        bodyWidth: frame.contentDocument.body.scrollWidth
      };
    })()`);
    if (frameOverflow) {
      assert.ok(
        Math.max(frameOverflow.scrollWidth, frameOverflow.bodyWidth) <=
          frameOverflow.innerWidth + 1,
        `${label} iframe 出现横向溢出：${JSON.stringify(frameOverflow)}`,
      );
    }
    return { ...outer, frame: frameOverflow };
  }

  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });

  const retiredUrls = await verifyRetiredEpochUrls();
  const questionA = {
    query: "大学毕业后应该考研还是直接工作",
    questionId: "e677e735-7e54-4d1a-ad79-3240bdb4d5fe",
  };
  const overviewA = await openOverview(questionA);
  const initialText = "我更看重先获得真实工作反馈，但会保留继续深造的可能。";
  await saveInitial(questionA, initialText);
  await navigate(overviewA.next);
  assert.ok((await evaluate("location.href")).includes("/time-machine?"));
  const timeA = await verifyTimeMachine(questionA);
  const epochA = await verifyEpoch(questionA);
  const factorsA = await verifyFactors(questionA);
  const collisionA = await verifyCollision(questionA);
  const rethinkA = await verifyRethink(questionA, {
    first: collisionA.names[0],
    second: collisionA.names[1],
  }, initialText);

  const questionB = {
    query: "AI 会取代教师吗",
    questionId: "00000000-0000-4000-8000-000000000001",
  };
  const overviewB = await openOverview(questionB);
  await navigate(overviewB.next);
  const timeB = await verifyTimeMachine(questionB);
  const epochB = await verifyEpoch(questionB);
  const factorsB = await verifyFactors(questionB);
  const collisionB = await verifyCollision(questionB);
  const rethinkB = await verifyRethink(questionB, {
    first: collisionB.names[0],
    second: collisionB.names[1],
  }, "");
  const collisionKeyB = `zhiyin.collision-pair:id:${questionB.questionId}`;
  const storedPairB = await evaluate(
    `localStorage.getItem(${JSON.stringify(collisionKeyB)})`,
  );
  assert.ok(storedPairB);
  const noSelection = await verifyNoSelectionState(
    questionB,
    collisionKeyB,
  );
  await evaluate(
    `localStorage.setItem(${JSON.stringify(collisionKeyB)}, ${JSON.stringify(storedPairB)}); true`,
  );
  const emptyFactors = await verifyEmptyFactors(questionA);

  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  const mobile = {};
  const stagePaths = [
    ["/overview", "overview", 1200],
    ["/question/postgrad-or-job/time-machine", "time-machine", 1400],
    ["/question/postgrad-or-job/epoch-echo", "epoch-echo", 1800],
    ["/question/postgrad-or-job/factors", "factors", 1600],
    ["/question/postgrad-or-job/collision", "collision", 1600],
    ["/question/postgrad-or-job/rethink", "rethink", 1600],
  ];
  for (const [route, label, waitMs] of stagePaths) {
    await navigate(
      `${baseUrl}${route}?q=${encodeURIComponent(questionA.query)}` +
        `&questionId=${questionA.questionId}`,
    );
    await sleep(waitMs);
    mobile[label] = await verifyNoHorizontalOverflow(label);
    if (label === "epoch-echo") {
      await waitForFrame(
        "iframe",
        `return doc.querySelectorAll(".rnode").length;`,
        (value) => Number(value) > 0,
        "手机端时代回声没有加载真实节点",
      );
      await capture("stage2-review-epoch-mobile.png");
    }
    if (label === "rethink") {
      await frameValue(
        ".trea-static-stage-frame",
        `doc.querySelector('[data-comparison="common"]')
          ?.scrollIntoView({ block: "center" }); return true;`,
      );
      await sleep(2_200);
      await capture("stage2-review-rethink-compare-mobile.png");
    }
  }

  assert.deepEqual(runtimeErrors, []);
  socket.close();
  console.log(
    JSON.stringify(
      {
        result: "Stage 2 browser A/B checks passed",
        questionA,
        questionB,
        overviewA: {
          focusCount: overviewA.focusCount,
          sourceLinks: overviewA.sourceLinks.length,
        },
        overviewB: {
          focusCount: overviewB.focusCount,
          sourceLinks: overviewB.sourceLinks.length,
        },
        timeA,
        timeB,
        epochA,
        epochB,
        factorsA,
        factorsB,
        collisionA,
        collisionB,
        rethinkA,
        rethinkB,
        noSelection,
        emptyFactors,
        retiredUrls,
        mobile,
        runtimeErrors,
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
  .finally(async () => {
    browser.kill();
    await sleep(300);
    const tempRoot = path.resolve(os.tmpdir());
    const resolvedProfile = path.resolve(profile);
    if (
      resolvedProfile.startsWith(`${tempRoot}${path.sep}`) &&
      path.basename(resolvedProfile).startsWith("questionverse-stage2-")
    ) {
      fs.rmSync(resolvedProfile, { recursive: true, force: true });
    }
  });
