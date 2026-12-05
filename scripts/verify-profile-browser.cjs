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
  process.env.QUESTIONVERSE_TEST_BASE || "http://localhost:3012";
const chromePaths = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);
const chromePath = chromePaths.find((candidate) => fs.existsSync(candidate));
assert.ok(chromePath, "未找到可用于验收的 Chrome 或 Edge");

const db = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const port = 9339;
const profileDir = fs.mkdtempSync(
  path.join(os.tmpdir(), "questionverse-profile-"),
);
const browser = spawn(
  chromePath,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`,
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true },
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getPageTarget() {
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
  const target = await getPageTarget();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  const waiters = new Map();
  const runtimeErrors = [];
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
      runtimeErrors.push(payload.params.exceptionDetails.text);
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
  }

  async function waitFor(expression, message) {
    const started = Date.now();
    while (Date.now() - started < 30_000) {
      if (await evaluate(expression)) return;
      await sleep(150);
    }
    if (runtimeErrors.length > 0) {
      console.error("Runtime errors:", runtimeErrors);
    }
    console.error(
      "Page diagnostics:",
      await evaluate(`(() => {
        const frame = document.querySelector(".profile-trea-frame");
        const doc = frame && frame.contentDocument;
        return {
          url: location.href,
          frame: Boolean(frame),
          frameSrc: frame?.src || null,
          ready: doc?.readyState || null,
          text: doc?.body?.innerText?.slice(0, 300) || null,
          records: doc?.querySelectorAll(".rec").length ?? null,
          explorations: localStorage.getItem("questionverse:explorations:v1"),
        };
      })()`),
    );
    throw new Error(message);
  }

  const visitorId = crypto.randomUUID();
  const questionId = "e677e735-7e54-4d1a-ad79-3240bdb4d5fe";
  const questionTitle = "大学毕业后应该考研还是直接工作";
  const otherQuestionId = "00000000-0000-4000-8000-000000000001";
  const otherTitle = "AI 会取代教师吗？";

  try {
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await navigate(`${baseUrl}/`);
    await evaluate(`(() => {
      localStorage.setItem("questionverse:visitor:v1", ${JSON.stringify(visitorId)});
      localStorage.setItem("questionverse:explorations:v1", ${JSON.stringify(
        JSON.stringify([
          {
            id: questionId,
            questionId,
            question: questionTitle,
            eyebrow: "知因六阶段 · 时代回声",
            href: `/question/postgrad-or-job/epoch-echo?q=${encodeURIComponent(
              questionTitle,
            )}&questionId=${questionId}`,
            visitedAt: "2026-11-24T12:00:00.000Z",
          },
          {
            id: otherQuestionId,
            questionId: otherQuestionId,
            question: otherTitle,
            eyebrow: "知因六阶段 · 成因探索",
            href: `/question/postgrad-or-job/factors?q=${encodeURIComponent(
              otherTitle,
            )}&questionId=${otherQuestionId}`,
            visitedAt: "2026-11-23T12:00:00.000Z",
          },
        ]),
      )});
      localStorage.setItem("questionverse:special-author:author-1", "1");
      localStorage.setItem(
        "zhiyin.favorites:id:${questionId}",
        JSON.stringify(["viewpoint:vp1", "finding-0"])
      );
      localStorage.setItem(
        "zhiyin-initial-view:id:${questionId}",
        JSON.stringify({
          text: "我更看重先进入真实岗位获得反馈，但愿意保留继续深造的可能。",
          savedAt: "2026-12-01T08:00:00.000Z"
        })
      );
      return true;
    })()`);

    const questionResponse = await fetch(`${baseUrl}/api/follows`, {
      method: "POST",
      headers: {
        "x-questionverse-visitor": visitorId,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "follow",
        slug: "live-d3b98d867ec3f9b0",
        questionId,
      }),
    });
    assert.equal(questionResponse.status, 200);

    await navigate(`${baseUrl}/me`);
    await waitFor(
      `(() => {
        const frame = document.querySelector(".profile-trea-frame");
        const doc = frame && frame.contentDocument;
        return !!doc && doc.querySelectorAll("#recList .rec").length === 2;
      })()`,
      "个人页没有渲染真实探索记录",
    );
    await evaluate(`(() => {
      const doc = document.querySelector(".profile-trea-frame").contentDocument;
      doc.querySelector("#gardenStage")?.scrollIntoView({ block: "center" });
      return true;
    })()`);
    await waitFor(
      `(() => {
        const doc = document.querySelector(".profile-trea-frame")?.contentDocument;
        const frame = doc?.querySelector("#gardenFrame");
        const gardenDoc = frame?.contentDocument;
        return !!gardenDoc?.querySelector("#questionverse-garden-embed-style")
          && !!gardenDoc.querySelector("#scene")
          && gardenDoc.querySelectorAll("#scene canvas").length > 0;
      })()`,
      "粒子橡树运行页没有完成场景加载与界面清理",
    );
    await sleep(1_800);

    const data = await evaluate(`(() => {
      const frame = document.querySelector(".profile-trea-frame");
      const doc = frame.contentDocument;
      const gardenDoc = doc.querySelector("#gardenFrame").contentDocument;
      const gardenUiSelectors = [
        "header.topbar",
        "footer.bottombar",
        ".side-note",
        ".star-panel",
        ".ending",
        ".ending-brand",
        ".home-state",
        ".entry-veil",
        ".veil",
        ".scene-fallback",
        ".brand",
      ];
      const records = [...doc.querySelectorAll("#recList .rec")].map((item) => ({
        title: item.querySelector(".rec-title")?.textContent,
        href: item.getAttribute("href"),
        target: item.getAttribute("target"),
      }));
      return {
        headerCount: document.querySelectorAll(".site-header").length,
        internalNav: doc.querySelector("header.nav")
          ? getComputedStyle(doc.querySelector("header.nav")).display
          : "removed",
        canvases: doc.querySelectorAll("canvas").length,
        stats: [...doc.querySelectorAll(".dial-num")].map((item) => item.textContent),
        nicknameFont: Number.parseFloat(
          getComputedStyle(doc.querySelector("#nicknameButton")).fontSize,
        ),
        pageGreeting: doc.querySelector("#pageGreeting")?.textContent,
        pageGreetingFont: Number.parseFloat(
          getComputedStyle(doc.querySelector("#pageGreeting")).fontSize,
        ),
        observerTextCount: [...doc.querySelectorAll("*")].filter(
          (element) =>
            element.children.length === 0 &&
            element.textContent?.trim() === "CELESTIAL DAWN · 观测员",
        ).length,
        greetCount: doc.querySelectorAll("#greet").length,
        gardenFrame: doc.querySelector("#gardenFrame")?.getAttribute("src") || "",
        gardenOverlayCount: doc.querySelectorAll(
          "#gardenStage .stage-copy, #gardenStage > .c",
        ).length,
        gardenVisibleUiCount: gardenUiSelectors.filter((selector) => {
          const element = gardenDoc.querySelector(selector);
          return element && getComputedStyle(element).display !== "none";
        }).length,
        gardenSceneDisplay: getComputedStyle(gardenDoc.querySelector("#scene")).display,
        gardenCanvases: gardenDoc.querySelectorAll("#scene canvas").length,
        dialLinks: [...doc.querySelectorAll(".dial-link")].map(
          (item) => item.getAttribute("href"),
        ),
        savedRows: doc.querySelectorAll("#savedList .rec").length,
        savedTitles: [...doc.querySelectorAll("#savedList .rec-title")].map(
          (item) => item.textContent,
        ),
        judgmentRows: doc.querySelectorAll("#judgmentList .rec").length,
        judgmentText: doc.querySelector("#judgmentList .rec-judgment")?.textContent,
        specialSectionCount: doc.querySelectorAll("#special-authors").length,
        specialDialCount: [...doc.querySelectorAll(".dial-label")].filter(
          (item) => item.textContent?.includes("特别关注"),
        ).length,
        records,
        empty: Boolean(doc.querySelector(".rec-empty")),
        frameOverflow:
          doc.documentElement.scrollWidth - doc.defaultView.innerWidth,
      };
    })()`);

    assert.equal(data.headerCount, 1);
    assert.equal(data.internalNav, "none");
    assert.equal(data.canvases, 1);
    assert.deepEqual(data.stats, ["2", "1", "2", "1"]);
    assert.ok(data.nicknameFont >= 24, "昵称按钮应继承问候标题字号");
    assert.equal(data.pageGreeting, "早晨好，探索者");
    assert.ok(data.pageGreetingFont >= 29, "页面问候标题最小字号应为 29px");
    assert.equal(data.observerTextCount, 0, "观测员说明行应已删除");
    assert.equal(data.greetCount, 0, "“夜深了”问候行应已删除");
    assert.ok(data.gardenFrame.includes("magic-garden-runtime"));
    assert.equal(data.gardenOverlayCount, 0, "庭院视窗内不应保留文字或装饰叠层");
    assert.equal(data.gardenVisibleUiCount, 0, "庭院运行页只应显示橡树场景");
    assert.notEqual(data.gardenSceneDisplay, "none");
    assert.ok(data.gardenCanvases > 0, "粒子橡树 Canvas 必须继续运行");
    assert.deepEqual(data.dialLinks, [
      "#my-records",
      "/following",
      "#saved-content",
      "#my-judgments",
    ]);
    assert.equal(data.savedRows, 2);
    assert.ok(data.savedTitles.every(Boolean));
    assert.equal(data.judgmentRows, 1);
    assert.ok(data.judgmentText?.includes("真实岗位"));
    assert.equal(data.specialSectionCount, 0);
    assert.equal(data.specialDialCount, 0);
    assert.equal(data.records.length, 2);
    assert.equal(data.records[0].title, questionTitle);
    assert.ok(data.records[0].href.includes(questionId));
    assert.equal(data.records[0].target, "_top");
    assert.equal(data.empty, false);
    assert.ok(data.frameOverflow <= 1);
    assert.deepEqual(runtimeErrors, []);

    await evaluate(`(() => {
      const doc = document.querySelector(".profile-trea-frame").contentDocument;
      doc.querySelector("#nicknameButton").click();
      doc.querySelector("#nicknameInput").value = "星海观察员";
      const canvas = doc.createElement("canvas");
      canvas.width = 80;
      canvas.height = 80;
      const context = canvas.getContext("2d");
      context.fillStyle = "#e3c789";
      context.fillRect(0, 0, 80, 80);
      return new Promise((resolve) => {
        canvas.toBlob((blob) => {
          const file = new File([blob], "avatar.png", { type: "image/png" });
          const transfer = new DataTransfer();
          transfer.items.add(file);
          const input = doc.querySelector("#avatarInput");
          input.files = transfer.files;
          input.dispatchEvent(new Event("change", { bubbles: true }));
          resolve(true);
        }, "image/png");
      });
    })()`);
    await waitFor(
      `document.querySelector(".profile-trea-frame").contentDocument
        ?.querySelector("#editorAvatarPreview")?.src.startsWith("data:image/")`,
      "自定义头像没有完成裁切预览",
    );
    await evaluate(`(() => {
      const doc = document.querySelector(".profile-trea-frame").contentDocument;
      doc.querySelector("#profileForm").requestSubmit();
      return true;
    })()`);
    await waitFor(
      `(() => {
        const doc = document.querySelector(".profile-trea-frame").contentDocument;
        return doc.querySelector("#profileEditor").hidden
          && doc.querySelector("#nickname").textContent === "星海观察员"
          && doc.querySelector("#avatarImage").src.startsWith("data:image/");
      })()`,
      "昵称或头像没有保存到个人页",
    );
    await navigate(`${baseUrl}/me`);
    await waitFor(
      `(() => {
        const doc = document.querySelector(".profile-trea-frame").contentDocument;
        return doc.querySelector("#nickname")?.textContent === "星海观察员"
          && doc.querySelector("#avatarImage")?.src.startsWith("data:image/");
      })()`,
      "刷新后个人资料没有保留",
    );
    const profilePersistence = await evaluate(`(() => {
      const doc = document.querySelector(".profile-trea-frame").contentDocument;
      return {
        nickname: doc.querySelector("#nickname").textContent,
        customAvatar: doc.querySelector("#avatarImage").src.startsWith("data:image/"),
      };
    })()`);
    assert.deepEqual(profilePersistence, {
      nickname: "星海观察员",
      customAvatar: true,
    });

    const screenshot = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    const output = path.join(
      process.cwd(),
      "shots",
      "profile-trea-integrated-1440.png",
    );
    fs.writeFileSync(output, Buffer.from(screenshot.data, "base64"));

    const unfollowResponse = await fetch(`${baseUrl}/api/follows`, {
      method: "POST",
      headers: {
        "x-questionverse-visitor": visitorId,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "unfollow",
        slug: "live-d3b98d867ec3f9b0",
        questionId,
      }),
    });
    assert.equal(unfollowResponse.status, 200);
    await evaluate(`(() => {
      localStorage.setItem("questionverse:explorations:v1", "[]");
      localStorage.removeItem("questionverse:special-author:author-1");
      localStorage.removeItem("zhiyin.favorites:id:${questionId}");
      localStorage.removeItem("zhiyin-initial-view:id:${questionId}");
      return true;
    })()`);
    await navigate(`${baseUrl}/me`);
    await waitFor(
      `document.querySelector(".profile-trea-frame")?.contentDocument
        ?.querySelectorAll("#recList .rec-empty").length === 1`,
      "空探索记录没有显示真实空状态",
    );
    await sleep(1_700);
    const emptyState = await evaluate(`(() => {
      const doc = document.querySelector(".profile-trea-frame").contentDocument;
      return {
        records: doc.querySelectorAll(".rec").length,
        empty: doc.querySelectorAll(".rec-empty").length,
        stats: [...doc.querySelectorAll(".dial-num")].map((item) => item.textContent),
      };
    })()`);
    assert.deepEqual(emptyState, {
      records: 0,
      empty: 3,
      stats: ["0", "0", "0", "0"],
    });

    console.log(
      JSON.stringify({
        result: "profile Trea integration checks passed",
        screenshot: output,
        stats: data.stats,
        records: data.records,
        canvases: data.canvases,
        profilePersistence,
        emptyState,
      }),
    );
  } finally {
    await db.from("follows").delete().eq("visitor_id", visitorId);
    browser.kill();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
