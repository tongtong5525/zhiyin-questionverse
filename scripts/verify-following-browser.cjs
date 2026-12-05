/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { loadEnvConfig } = require("@next/env");
const { createClient } = require("@supabase/supabase-js");

loadEnvConfig(process.cwd(), false);

const baseUrl =
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3011";
const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(supabaseUrl && serviceKey, "Supabase 服务端配置不可用");

const db = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const chromePaths = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);
const chromePath = chromePaths.find((candidate) => fs.existsSync(candidate));
assert.ok(chromePath, "未找到可用于验收的 Chrome 或 Edge");

const port = 9337;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "questionverse-follow-"));
const browser = spawn(
  chromePath,
  [
    "--headless=new",
    "--disable-gpu",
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

async function getPageTarget() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === "page");
      if (page?.webSocketDebuggerUrl) return page;
    } catch {
      // The debugging endpoint starts shortly after the browser process.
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
      runtimeErrors.push(payload.params.exceptionDetails.text);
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
      throw new Error(
        result.exceptionDetails.exception?.description ||
          result.exceptionDetails.text,
      );
    }
    return result.result.value;
  }

  async function navigate(url) {
    const loaded = waitForEvent("Page.loadEventFired");
    await send("Page.navigate", { url });
    await loaded;
  }

  async function reload() {
    const loaded = waitForEvent("Page.loadEventFired");
    await send("Page.reload", { ignoreCache: true });
    await loaded;
  }

  async function waitFor(expression, message, timeoutMs = 30_000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (await evaluate(expression)) return;
      await sleep(120);
    }
    throw new Error(message);
  }

  async function frameEval(expression) {
    const wrapped = `(() => {
      const frame = document.querySelector(".following-trea-frame");
      if (!frame || !frame.contentDocument) return null;
      const doc = frame.contentDocument;
      const win = frame.contentWindow;
      return (${expression})(win, doc);
    })()`;
    try {
      return await evaluate(wrapped);
    } catch (error) {
      console.error(wrapped);
      throw error;
    }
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

  const visitorId = crypto.randomUUID();
  let questions = [];

  try {
    const { data, error } = await db
      .from("questions")
      .select("id,slug,title,category")
      .eq("status", "published")
      .order("updated_at", { ascending: false })
      .limit(3);
    assert.ifError(error);
    questions = data ?? [];
    assert.equal(questions.length, 3, "至少需要三个已发布问题");

    for (const question of questions) {
      const response = await fetch(`${baseUrl}/api/follows`, {
        method: "POST",
        headers: {
          "x-questionverse-visitor": visitorId,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "follow",
          slug: question.slug,
          questionId: question.id,
        }),
      });
      assert.equal(response.status, 200);
    }

    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await navigate(`${baseUrl}/`);
    await evaluate(
      `localStorage.setItem("questionverse:visitor:v1", ${JSON.stringify(visitorId)})`,
    );
    await navigate(`${baseUrl}/following`);

    await waitFor(
      `(() => {
        const frame = document.querySelector(".following-trea-frame");
        const doc = frame && frame.contentDocument;
        return !!doc && doc.querySelectorAll(".beacon").length === 3;
      })()`,
      "关注页没有生成三个真实信标",
    );

    const initial = await evaluate(`(() => {
      const frame = document.querySelector(".following-trea-frame");
      const doc = frame.contentDocument;
      const stage = doc.querySelector(".stage").getBoundingClientRect();
      const columns = getComputedStyle(doc.querySelector(".stage"))
        .gridTemplateColumns.split(" ").map(parseFloat);
      const idle = doc.querySelector("#idle");
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        headerDisplay: getComputedStyle(document.querySelector(".site-header")).display,
        footerDisplay: getComputedStyle(document.querySelector(".site-footer")).display,
        frameWidth: frame.getBoundingClientRect().width,
        stageWidth: stage.width,
        leftRatio: columns[0] / (columns[0] + columns[1]),
        beaconCount: doc.querySelectorAll(".beacon").length,
        titles: [...doc.querySelectorAll(".b-title")].map((node) => node.textContent),
        idleOpacity: getComputedStyle(idle).opacity,
        shellLive: doc.querySelector("#holoShell").classList.contains("is-live"),
        starfieldWidth: doc.querySelector("#starfield").width,
        stageFxWidth: doc.querySelector("#stageFx").width,
      };
    })()`);

    assert.ok(initial.overflow <= 1, "桌面关注页出现横向溢出");
    assert.equal(initial.headerDisplay, "none", "Tre a 页面不应叠加全局页头");
    assert.equal(initial.footerDisplay, "none", "Trea 页面不应叠加全局页脚");
    assert.ok(initial.leftRatio > 0.3 && initial.leftRatio < 0.4, "左右分栏比例异常");
    assert.equal(initial.beaconCount, 3);
    assert.equal(new Set(initial.titles).size, 3);
    assert.equal(initial.idleOpacity, "1", "未选择话题时应保留待机全息");
    assert.equal(initial.shellLive, false, "未选择话题时不应显示详情投影");
    assert.ok(initial.starfieldWidth > 0 && initial.stageFxWidth > 0);
    const screenshotIdle = await screenshot("following-integration-idle-1440.png");

    const firstTitle = questions[0].title;
    const secondTitle = questions[1].title;

    await frameEval(`() => {
      const target = [...doc.querySelectorAll(".beacon")]
        .find((node) => node.querySelector(".b-title")?.textContent === ${JSON.stringify(firstTitle)});
      target.click();
      return true;
    }`);
    await waitFor(
      `(() => {
        const doc = document.querySelector(".following-trea-frame").contentDocument;
        return doc.querySelector(".d-title")?.textContent === ${JSON.stringify(firstTitle)}
          && (doc.querySelector("#beamPath").getAttribute("d") || "").length > 10;
      })()`,
      "点击第一个信标后没有显示对应投影",
    );

    const firstSelection = await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      const title = doc.querySelector(".d-title")?.textContent;
      const href = doc.querySelector(".btn-primary")?.getAttribute("href");
      const beam = doc.querySelector("#beamPath").getAttribute("d");
      const detail = doc.querySelector(".detail").getBoundingClientRect();
      return {
        title,
        href,
        beam,
        category: doc.querySelector(".chip")?.textContent,
        detailWidth: detail.width,
        canvasCount: doc.querySelectorAll("canvas").length,
      };
    }`);
    assert.equal(firstSelection.title, firstTitle);
    assert.ok(firstSelection.href.includes(
      `questionId=${encodeURIComponent(questions[0].id)}`,
    ));
    assert.ok(firstSelection.href.includes(
      `q=${encodeURIComponent(firstTitle)}`,
    ));
    assert.ok(firstSelection.beam.length > 10, "信标到投影的金色光束没有绘制");
    assert.ok(firstSelection.detailWidth > 0);
    assert.equal(firstSelection.canvasCount, 2);

    await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      const target = [...doc.querySelectorAll(".beacon")]
        .find((node) => node.querySelector(".b-title")?.textContent === ${JSON.stringify(secondTitle)});
      target.click();
      return true;
    }`);
    await waitFor(
      `(() => {
        const doc = document.querySelector(".following-trea-frame").contentDocument;
        return doc.querySelector(".d-title")?.textContent === ${JSON.stringify(secondTitle)};
      })()`,
      "切换第二个信标时投影数据串题",
    );

    const searchToken = secondTitle.slice(0, 2);
    await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      const input = doc.querySelector("#searchInput");
      input.value = ${JSON.stringify(searchToken)};
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }`);
    await waitFor(
      `document.querySelector(".following-trea-frame").contentDocument
        .querySelectorAll(".beacon").length === 1`,
      "搜索没有筛选出唯一关注问题",
    );

    await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      doc.querySelector("#searchClear").click();
      return true;
    }`);
    await waitFor(
      `document.querySelector(".following-trea-frame").contentDocument
        .querySelectorAll(".beacon").length === 3`,
      "清空搜索后没有恢复全部信标",
    );

    await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      doc.querySelector('[data-sort="updated"]').click();
      return doc.querySelector(".sort.on")?.dataset.sort === "updated";
    }`);
    await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      doc.querySelector('[data-sort="followed"]').click();
      return doc.querySelector(".sort.on")?.dataset.sort === "followed";
    }`);

    await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      doc.querySelector('[data-sort="title"]').click();
      return true;
    }`);
    const sortedTitles = await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      return [...doc.querySelectorAll(".b-title")].map((node) => node.textContent);
    }`);
    assert.deepEqual(
      sortedTitles,
      [...sortedTitles].sort((a, b) => a.localeCompare(b, "zh-Hans-CN")),
      "名称排序结果不正确",
    );

    await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      doc.querySelector('[data-filter="new"]').click();
      return true;
    }`);
    await waitFor(
      `(() => {
        const doc = document.querySelector(".following-trea-frame").contentDocument;
        return doc.querySelectorAll(".beacon").length === 0
          && !!doc.querySelector(".list-note");
      })()`,
      "没有真实更新时“有新内容”筛选应显示空结果",
    );
    await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      doc.querySelector('[data-filter="all"]').click();
      return true;
    }`);

    const second = questions[1];
    const exploration = {
      id: second.id,
      questionId: second.id,
      question: second.title,
      eyebrow: "知因六阶段 · 时光机",
      href: `/question/postgrad-or-job/time-machine?q=${encodeURIComponent(
        second.title,
      )}&questionId=${second.id}`,
      visitedAt: new Date().toISOString(),
    };
    await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      doc.defaultView.localStorage.setItem(
        "questionverse:explorations:v1",
        ${JSON.stringify(JSON.stringify([exploration]))}
      );
      return true;
    }`);
    await reload();
    await waitFor(
      `(() => {
        const frame = document.querySelector(".following-trea-frame");
        return frame && frame.contentDocument
          && frame.contentDocument.querySelectorAll(".beacon").length === 3;
      })()`,
      "刷新后关注信标没有恢复",
    );

    await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      const target = [...doc.querySelectorAll(".beacon")]
        .find((node) => node.querySelector(".b-title")?.textContent === ${JSON.stringify(secondTitle)});
      target.click();
      return true;
    }`);
    await waitFor(
      `(() => {
        const doc = document.querySelector(".following-trea-frame").contentDocument;
        return doc.querySelector(".d-title")?.textContent === ${JSON.stringify(secondTitle)};
      })()`,
      "刷新后无法重新选择关注问题",
    );
    const progressSelection = await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      return {
        href: doc.querySelector(".btn-primary")?.getAttribute("href"),
        hint: doc.querySelector(".hint")?.textContent,
        stage: doc.querySelectorAll(".d-meta .v")[2]?.textContent,
      };
    }`);
    assert.ok(progressSelection.href.startsWith("/question/postgrad-or-job/time-machine?"));
    assert.ok(progressSelection.hint.includes("时光机"));
    assert.ok(progressSelection.stage.includes("第 2 / 6 阶段"));

    await send("Emulation.setDeviceMetricsOverride", {
      width: 1024,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(350);
    const desktop1024 = await evaluate(`(() => {
      const frame = document.querySelector(".following-trea-frame");
      const doc = frame.contentDocument;
      return {
        outerOverflow: document.documentElement.scrollWidth - innerWidth,
        frameOverflow: doc.documentElement.scrollWidth - doc.defaultView.innerWidth,
        canvasWidth: doc.querySelector("#stageFx").getBoundingClientRect().width,
      };
    })()`);
    assert.ok(desktop1024.outerOverflow <= 1);
    assert.ok(desktop1024.frameOverflow <= 1);
    assert.ok(desktop1024.canvasWidth > 0);
    const screenshot1024 = await screenshot("following-integration-1024.png");

    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await sleep(350);
    const narrow = await evaluate(`(() => {
      const frame = document.querySelector(".following-trea-frame");
      const doc = frame.contentDocument;
      return {
        outerOverflow: document.documentElement.scrollWidth - innerWidth,
        frameOverflow: doc.documentElement.scrollWidth - doc.defaultView.innerWidth,
        bodyOverflow: doc.body.scrollWidth - doc.defaultView.innerWidth,
      };
    })()`);
    const screenshot390 = await screenshot("following-integration-390.png");

    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(350);
    const screenshot1440 = await screenshot("following-integration-1440.png");

    const selectedId = second.id;
    await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      doc.querySelector("#unfollowBtn").click();
      return true;
    }`);
    await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      doc.querySelector(".cfm-yes").click();
      return true;
    }`);
    await waitFor(
      `document.querySelector(".following-trea-frame").contentDocument
        .querySelectorAll(".beacon").length === 2`,
      "取消关注后信标没有移除",
    );
    const afterUnfollow = await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      return {
        titles: [...doc.querySelectorAll(".b-title")].map((node) => node.textContent),
        detailTitle: doc.querySelector(".d-title")?.textContent || "",
      };
    }`);
    assert.equal(afterUnfollow.titles.includes(secondTitle), false);
    assert.ok(afterUnfollow.detailTitle);
    assert.notEqual(afterUnfollow.detailTitle, secondTitle);

    await reload();
    await waitFor(
      `document.querySelector(".following-trea-frame").contentDocument
        .querySelectorAll(".beacon").length === 2`,
      "刷新后取消关注状态没有持久化",
    );

    const remaining = await fetch(`${baseUrl}/api/follows`, {
      headers: { "x-questionverse-visitor": visitorId },
      cache: "no-store",
    }).then((response) => response.json());
    for (const record of remaining.follows) {
      const response = await fetch(`${baseUrl}/api/follows`, {
        method: "POST",
        headers: {
          "x-questionverse-visitor": visitorId,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "unfollow",
          slug: record.slug,
          questionId: record.questionId,
        }),
      });
      assert.equal(response.status, 200);
    }

    await reload();
    await waitFor(
      `(() => {
        const frame = document.querySelector(".following-trea-frame");
        const doc = frame && frame.contentDocument;
        return !!doc && !doc.querySelector("#void").hidden;
      })()`,
      "空关注列表没有显示待机空状态",
    );
    const emptyState = await frameEval(`() => {
      const doc = document.querySelector(".following-trea-frame").contentDocument;
      return {
        text: doc.querySelector("#void")?.textContent,
        beaconCount: doc.querySelectorAll(".beacon").length,
      };
    }`);
    assert.ok(emptyState.text.includes("还没有关注的问题"));
    assert.equal(emptyState.beaconCount, 0);

    assert.deepEqual(runtimeErrors, [], "浏览器出现运行时异常");
    console.log(
      JSON.stringify({
        result: "following browser checks passed",
        visitorDataIsolated: true,
        selectedQuestionPersisted: selectedId,
        screenshots: [
          screenshotIdle,
          screenshot390,
          screenshot1024,
          screenshot1440,
        ],
        layout: initial,
        desktop1024,
        narrow,
        runtimeErrors,
      }),
    );
  } finally {
    await db.from("follows").delete().eq("visitor_id", visitorId);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    browser.kill();
  });
