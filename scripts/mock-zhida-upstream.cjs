/* eslint-disable @typescript-eslint/no-require-imports */
const http = require("node:http");

const port = Number(process.env.ZHIDA_MOCK_PORT || 3997);
const state = {
  scenario: "success",
  quotaRemaining: 12,
  quotaCalls: 0,
  chatCalls: 0,
  aborted: 0,
  validationFailures: [],
  lastBodyKeys: null,
  lastModel: null,
  authHeaderPresent: false,
  timestampIsSeconds: false,
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

function sseData(payload) {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

function chunk(id, delta, finishReason = null) {
  return sseData({
    id,
    object: "chat.completion.chunk",
    created: 1764060000,
    model: state.lastModel,
    choices: [
      {
        index: 0,
        delta,
        finish_reason: finishReason,
      },
    ],
  });
}

function startStream(response) {
  response.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
}

async function streamSuccess(response, scenario) {
  startStream(response);
  const id = `chatcmpl-${scenario}`;
  const close = () => {
    if (!response.destroyed) response.end();
  };
  response.on("close", () => {
    if (!response.writableEnded) state.aborted += 1;
  });

  if (scenario === "timeout") {
    response.write(": keep-alive\n\n");
    return;
  }

  response.write(": keep-alive\n\n");
  await sleep(20);
  if (response.destroyed) return;

  const reasoning = chunk(id, {
    reasoning_content: "先区分定义、原理和应用条件。",
  });
  response.write(reasoning.slice(0, 17));
  await sleep(12);
  response.write(reasoning.slice(17));

  await sleep(20);
  if (response.destroyed) return;
  response.write(
    chunk(id, {
      content: "机器学习是一类从数据中学习规律的方法。",
    }),
  );

  if (scenario === "abrupt") {
    close();
    return;
  }

  if (scenario === "slow") {
    let heartbeat = 0;
    const timer = setInterval(() => {
      if (response.destroyed || response.writableEnded) {
        clearInterval(timer);
        return;
      }
      response.write(`: keep-alive ${++heartbeat}\n\n`);
    }, 250);
    response.on("close", () => clearInterval(timer));
    return;
  }

  await sleep(320);
  if (response.destroyed) return;
  response.write(
    chunk(id, {
      content:
        "\n\n核心是让模型从样本中估计模式，再用未见数据检验泛化能力。",
    }),
  );

  if (scenario === "stream-error") {
    await sleep(70);
    if (response.destroyed) return;
    response.write(
      sseData({
        id,
        object: "chat.completion.chunk",
        model: state.lastModel,
        choices: [{ index: 0, delta: {}, finish_reason: "error" }],
        error: {
          message: "Mock upstream stream failure",
          type: "server_error",
          code: "internal_error",
        },
      }),
    );
    if (!response.destroyed) response.write("data: [DONE]\n\n");
    close();
    return;
  }

  await sleep(280);
  if (response.destroyed) return;
  response.write(
    chunk(id, {
      content:
        `\n\n真实应用仍需区分训练数据、评价指标和部署环境，资料不足时应继续核验。\n${Array.from(
          { length: 30 },
          (_, index) =>
            `核验条件 ${String(index + 1).padStart(2, "0")}：明确样本范围、评价指标、部署主体和可观察结果；没有来源时继续标记为待核验。`,
        ).join("\n")}`,
    }),
  );
  await sleep(260);
  if (response.destroyed) return;
  response.write(chunk(id, {}, "stop"));

  if (scenario !== "no-done") {
    await sleep(15);
    if (!response.destroyed) response.write("data: [DONE]\n\n");
  }
  close();
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://127.0.0.1:${port}`);

  if (request.method === "GET" && url.pathname === "/__stats") {
    sendJson(response, 200, state);
    return;
  }

  if (request.method === "POST" && url.pathname === "/__control") {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      try {
        const next = JSON.parse(body || "{}");
        if (typeof next.scenario === "string") {
          state.scenario = next.scenario;
        }
        if (Number.isSafeInteger(next.quotaRemaining)) {
          state.quotaRemaining = next.quotaRemaining;
        }
        if (next.resetCounters) {
          state.quotaCalls = 0;
          state.chatCalls = 0;
          state.aborted = 0;
          state.validationFailures = [];
        }
        sendJson(response, 200, state);
      } catch {
        sendJson(response, 400, { error: "invalid control JSON" });
      }
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/quota") {
    state.quotaCalls += 1;
    sendJson(response, 200, {
      Code: 0,
      Message: "success",
      Data: [
        {
          APIID: "zhida_openai",
          APIName: "直答",
          TotalQuota: 100,
          TotalUsed: 100 - state.quotaRemaining,
          RemainingQuota: state.quotaRemaining,
        },
      ],
    });
    return;
  }

  if (
    request.method === "POST" &&
    url.pathname === "/v1/chat/completions"
  ) {
    state.chatCalls += 1;
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", async () => {
      let parsed;
      try {
        parsed = JSON.parse(body);
      } catch {
        state.validationFailures.push("invalid-json");
        sendJson(response, 400, {
          error: {
            code: "invalid_request_error",
            message: "invalid JSON",
          },
        });
        return;
      }

      state.lastBodyKeys = Object.keys(parsed).sort();
      state.lastModel = parsed.model;
      state.authHeaderPresent = Boolean(
        request.headers.authorization?.startsWith("Bearer "),
      );
      const timestamp = Number(request.headers["x-request-timestamp"]);
      state.timestampIsSeconds =
        Number.isSafeInteger(timestamp) &&
        Math.abs(timestamp - Math.floor(Date.now() / 1000)) < 30;

      if (
        JSON.stringify(state.lastBodyKeys) !==
          JSON.stringify(["messages", "model", "stream"]) ||
        parsed.stream !== true
      ) {
        state.validationFailures.push("unexpected-body-fields");
      }
      if (!state.authHeaderPresent) {
        state.validationFailures.push("missing-auth-header");
      }
      if (!state.timestampIsSeconds) {
        state.validationFailures.push("invalid-timestamp");
      }

      const scenario = state.scenario;
      if (scenario === "auth") {
        sendJson(response, 401, {
          error: {
            code: "invalid_api_key",
            type: "authentication_error",
            message: "Mock invalid credential",
          },
        });
        return;
      }
      if (scenario === "rate") {
        sendJson(response, 429, {
          error: {
            code: "rate_limit_exceeded",
            type: "rate_limit",
            message: "Mock rate limit",
          },
        });
        return;
      }
      if (scenario === "network") {
        request.socket.destroy();
        return;
      }

      state.quotaRemaining = Math.max(0, state.quotaRemaining - 1);
      await streamSuccess(response, scenario);
    });
    return;
  }

  sendJson(response, 404, { error: "not found" });
});

server.listen(port, "127.0.0.1", () => {
  process.stdout.write(
    JSON.stringify({ ready: true, port, kind: "zhida-mock-upstream" }) + "\n",
  );
});

function shutdown() {
  server.close(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
