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
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3001";
const port = 9331;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "questionverse-p0-"));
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

  const waitForEvent = (method, timeoutMs = 20_000) =>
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
      throw new Error(result.exceptionDetails.text);
    }
    return result.result.value;
  }

  async function navigate(url, timeoutMs = 30_000) {
    const loaded = waitForEvent("Page.loadEventFired", timeoutMs);
    await send("Page.navigate", { url });
    await loaded;
  }

  async function waitForValue(
    expression,
    predicate,
    message,
    timeoutMs = 60_000,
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

  async function submitFromHome(query) {
    await navigate(`${baseUrl}/`);
    await waitForValue(
      `Boolean(
        document.querySelector("#question-search") &&
        document.querySelector(".question-search") &&
        document.querySelector(".question-search button[type='submit']")
      )`,
      Boolean,
      "首页问题输入框没有完成渲染",
    );
    await sleep(1_200);
    await evaluate(`(() => {
      const input = document.querySelector("#question-search");
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      ).set;
      setter.call(input, ${JSON.stringify(query)});
      input.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        inputType: "insertText",
        data: ${JSON.stringify(query)}
      }));
      return input.value;
    })()`);
    await sleep(500);
    await evaluate(
      `document.querySelector(".question-search button[type='submit']").click()`,
    );

    const href = await waitForValue(
      "location.href",
      (value) =>
        typeof value === "string" &&
        value.includes("/explore?") &&
        value.includes("questionId="),
      `首页提交“${query}”后没有进入带 questionId 的 /explore`,
    );
    const parsed = new URL(href);
    const questionId = parsed.searchParams.get("questionId");
    assert.ok(
      /^[0-9a-f-]{36}$/i.test(questionId || ""),
      "首页提交没有返回真实 questionId",
    );

    const stageHref = await waitForValue(
      `document.querySelector(".live-time-machine-handoff a")?.href || ""`,
      (value) =>
        typeof value === "string" &&
        value.includes("questionId=") &&
        value.includes(encodeURIComponent(questionId)),
      `“${query}”的五阶段入口没有携带同一 questionId`,
    );
    return {
      query,
      questionId: questionId.toLowerCase(),
      exploreHref: href,
      stageHref,
    };
  }

  async function readTopic(question) {
    const params = new URLSearchParams({
      q: question.query,
      questionId: question.questionId,
    });
    return evaluate(`(async () => {
      const response = await fetch(${JSON.stringify(
        `${baseUrl}/api/trea-journey`,
      )} + "?" + ${JSON.stringify(params.toString())}, { cache: "no-store" });
      return {
        status: response.status,
        payload: await response.json()
      };
    })()`);
  }

  async function openStage(question, stage) {
    const url =
      `${baseUrl}/question/postgrad-or-job/${stage}` +
      `?q=${encodeURIComponent(question.query)}` +
      `&questionId=${question.questionId}`;
    await navigate(url);
    return waitForValue(
      `document.querySelector(".trea-static-stage-frame")?.getAttribute("src") || ""`,
      (value) =>
        typeof value === "string" &&
        value.includes("questionId=") &&
        value.includes(question.questionId),
      `${stage} 页面 iframe 没有保留 questionId`,
    );
  }

  const questionA = await submitFromHome(
    "大学毕业后应该考研还是直接工作？",
  );
  const topicA = await readTopic(questionA);
  assert.equal(topicA.status, 200);
  assert.equal(topicA.payload.ok, true);
  assert.equal(topicA.payload.questionId, questionA.questionId);
  assert.equal(topicA.payload.topic.questionId, questionA.questionId);

  const stageEntry = await evaluate(
    `document.querySelector(".live-time-machine-handoff a").click(); true`,
  );
  assert.equal(stageEntry, true);
  await waitForValue(
    "location.href",
    (value) =>
      typeof value === "string" &&
      value.includes("/overview?") &&
      value.includes(questionA.questionId),
    "点击观点速览入口后没有保留 questionId",
  );
  await navigate(
    `${baseUrl}/question/postgrad-or-job/time-machine` +
      `?q=${encodeURIComponent(questionA.query)}` +
      `&questionId=${questionA.questionId}`,
  );
  await waitForValue(
    `document.querySelector(".trea-static-stage-frame")?.getAttribute("src") || ""`,
    (value) =>
      typeof value === "string" && value.includes(questionA.questionId),
    "时光机 iframe 没有保留 questionId",
  );
  const factorsFrameA = await openStage(questionA, "factors");
  assert.ok(factorsFrameA.includes(encodeURIComponent(questionA.questionId)));
  await openStage(questionA, "collision");
  await openStage(questionA, "rethink");
  await navigate(
    `${baseUrl}/question/postgrad-or-job/epoch-echo` +
      `?q=${encodeURIComponent(questionA.query)}` +
      `&questionId=${questionA.questionId}`,
  );
  await waitForValue(
    `document.querySelector("iframe[src*='epoch-echo']")?.getAttribute("src") || ""`,
    (value) =>
      typeof value === "string" &&
      value.includes(questionA.questionId),
    "时代回声 iframe 没有保留 questionId",
  );

  const questionB = await submitFromHome("AI 会取代教师吗？");
  assert.notEqual(questionB.questionId, questionA.questionId);
  const topicB = await readTopic(questionB);
  assert.equal(topicB.status, 200);
  assert.equal(topicB.payload.ok, true);
  assert.equal(topicB.payload.questionId, questionB.questionId);
  assert.equal(topicB.payload.topic.questionId, questionB.questionId);

  await openStage(questionB, "factors");

  const explorations = await evaluate(
    `JSON.parse(localStorage.getItem("questionverse:explorations:v1") || "[]")`,
  );
  const recordA = explorations.find(
    (item) => item.questionId === questionA.questionId,
  );
  const recordB = explorations.find(
    (item) => item.questionId === questionB.questionId,
  );
  assert.ok(recordA, "问题 A 的探索记录不存在");
  assert.ok(recordB, "问题 B 的探索记录不存在或覆盖了 A");
  assert.equal(recordA.id, questionA.questionId);
  assert.equal(recordB.id, questionB.questionId);
  assert.ok(recordA.href.includes(questionA.questionId));
  assert.ok(recordB.href.includes(questionB.questionId));
  assert.ok(
    explorations.every((item) => item.id !== "postgrad-or-job"),
    "探索记录不得继续使用固定 postgrad-or-job 身份",
  );

  const sourceIdsA = new Set(
    (topicA.payload.topic.sourceLinks || []).map((item) => item.id),
  );
  const sourceIdsB = new Set(
    (topicB.payload.topic.sourceLinks || []).map((item) => item.id),
  );
  const sharedSourceIds = [...sourceIdsA].filter((id) =>
    sourceIdsB.has(id),
  );
  assert.deepEqual(
    sharedSourceIds,
    [],
    "A/B 两轮检索不应共享同一来源身份",
  );

  const mismatchParams = new URLSearchParams({
    q: questionA.query,
    questionId: questionB.questionId,
  });
  const mismatchUrl = `${baseUrl}/api/trea-journey?${mismatchParams.toString()}`;
  const mismatch = await evaluate(`fetch(
    ${JSON.stringify(mismatchUrl)},
    {
      cache: "no-store",
      headers: {}
    }
  ).then(async (response) => ({
    status: response.status,
    payload: await response.json()
  }))`);
  assert.equal(mismatch.status, 409);
  assert.equal(mismatch.payload.ok, false);

  const collisionKey = `zhiyin.collision-pair:id:${questionB.questionId}`;
  await evaluate(
    `localStorage.setItem(${JSON.stringify(
      collisionKey,
    )}, ${JSON.stringify(JSON.stringify(["vp1", "vp2"]))}); true`,
  );
  await navigate(
    `${baseUrl}/trea-runtime/journey-stage-runtime/06-archive.html` +
      `?q=${encodeURIComponent(questionB.query)}` +
      `&questionId=${questionB.questionId}`,
  );
  const normalizedKeys = await evaluate(`(() => {
    const first = ZYIdentity.scopedKey(
      "questionverse:favorites",
      "  ＡＩ　会取代教师吗？？ ",
      ""
    );
    const second = ZYIdentity.scopedKey(
      "questionverse:favorites",
      "AI 会取代教师吗",
      ""
    );
    return [first, second];
  })()`);
  assert.equal(normalizedKeys[0], normalizedKeys[1]);
  const selectedBody = await waitForValue(
    "document.body.innerText",
    (value) =>
      typeof value === "string" && value.includes("本次实际比较"),
    "有实际观点选择时，重新认识页没有使用本次选择",
  );
  assert.ok(!selectedBody.includes("Frey & Osborne"));
  assert.ok(!selectedBody.includes("Autor"));
  assert.ok(!selectedBody.includes("2013 / 2017"));

  await evaluate(
    `localStorage.removeItem(${JSON.stringify(collisionKey)}); true`,
  );
  await navigate(
    `${baseUrl}/trea-runtime/journey-stage-runtime/06-archive.html` +
      `?q=${encodeURIComponent(questionB.query)}` +
      `&questionId=${questionB.questionId}` +
      "&case=no-selection",
  );
  await waitForValue(
    "document.body.innerText",
    (value) =>
      typeof value === "string" &&
      value.includes("本次没有记录到两条实际选中的观点"),
    "没有观点选择时，重新认识页没有显示资料不足",
  );

  const aiTeacherLink = await evaluate(`(async () => {
    const response = await fetch(
      ${JSON.stringify(
        `${baseUrl}/question/ai-teacher?q=${encodeURIComponent(questionB.query)}&questionId=${questionB.questionId}`,
      )},
      { cache: "no-store" }
    );
    const html = await response.text();
    return {
      status: response.status,
      hasTimeline: html.includes("/timeline?q="),
      hasId: html.includes(${JSON.stringify(questionB.questionId)})
    };
  })()`);
  assert.equal(aiTeacherLink.status, 200);
  assert.equal(aiTeacherLink.hasTimeline, true);
  assert.equal(aiTeacherLink.hasId, true);

  assert.deepEqual(runtimeErrors, []);
  socket.close();
  console.log(
    JSON.stringify({
      result: "P0 browser A/B checks passed",
      questionA,
      questionB,
      recordA: {
        id: recordA.id,
        questionId: recordA.questionId,
      },
      recordB: {
        id: recordB.id,
        questionId: recordB.questionId,
      },
      sourceCountA: sourceIdsA.size,
      sourceCountB: sourceIdsB.size,
      sharedSourceCount: sharedSourceIds.length,
      mismatchStatus: mismatch.status,
    }),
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
      path.basename(resolvedProfile).startsWith("questionverse-p0-")
    ) {
      fs.rmSync(resolvedProfile, { recursive: true, force: true });
    }
  });
