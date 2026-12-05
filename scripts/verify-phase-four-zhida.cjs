/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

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

const {
  createZhidaService,
  ZhidaError,
} = require(path.join(__dirname, "..", "lib", "zhida-service.ts"));
const {
  ServerSentEventParser,
} = require(path.join(__dirname, "..", "lib", "sse-events.ts"));
const {
  ZHIDA_MODELS,
} = require(path.join(__dirname, "..", "lib", "zhida-types.ts"));

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sse(event, payload) {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

function quotaResponse(remaining = 12) {
  return Response.json({
    Code: 0,
    Message: "success",
    Data: [
      {
        APIID: "zhida_openai",
        APIName: "直答",
        TotalQuota: 100,
        TotalUsed: 100 - remaining,
        RemainingQuota: remaining,
      },
    ],
  });
}

function jsonFailure(status, code, message, type = "server_error") {
  return Response.json(
    { error: { code, type, message } },
    { status },
  );
}

function streamingResponse(text, options = {}) {
  const {
    delayMs = 0,
    closeAfterMs,
    split = false,
    onCancel,
    signal,
  } = options;
  const bytes = encoder.encode(text);
  return new Response(
    new ReadableStream({
      async start(controller) {
        let aborted = false;
        signal?.addEventListener(
          "abort",
          () => {
            aborted = true;
            try {
              controller.error(
                new DOMException("Mock timeout", "AbortError"),
              );
            } catch {
              // The body is already closed.
            }
          },
          { once: true },
        );
        try {
          if (delayMs) await sleep(delayMs);
          if (aborted) return;
          if (split) {
            const points = [
              1,
              2,
              8,
              24,
              Math.floor(bytes.length / 2),
              bytes.length - 3,
              bytes.length,
            ];
            let start = 0;
            for (const point of points) {
              if (point <= start) continue;
              controller.enqueue(bytes.slice(start, point));
              start = point;
              await sleep(6);
              if (aborted) return;
            }
          } else {
            controller.enqueue(bytes);
          }
          if (closeAfterMs !== undefined) {
            await sleep(closeAfterMs);
            if (!aborted) controller.close();
          }
        } catch {
          // Cancellation can close the stream while the mock is sleeping.
        }
      },
      cancel() {
        onCancel?.();
      },
    }),
    {
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
    },
  );
}

function timelineResponse(segments, options = {}) {
  const { signal } = options;
  return new Response(
    new ReadableStream({
      async start(controller) {
        let aborted = false;
        signal?.addEventListener(
          "abort",
          () => {
            aborted = true;
            try {
              controller.error(
                new DOMException("Mock timeout", "AbortError"),
              );
            } catch {
              // The body is already closed.
            }
          },
          { once: true },
        );
        try {
          for (const segment of segments) {
            if (segment.delayMs) await sleep(segment.delayMs);
            if (aborted) return;
            const bytes = encoder.encode(segment.text);
            if (segment.splitAt) {
              controller.enqueue(bytes.slice(0, segment.splitAt));
              await sleep(5);
              controller.enqueue(bytes.slice(segment.splitAt));
            } else {
              controller.enqueue(bytes);
            }
          }
          controller.close();
        } catch {
          // Cancellation can close the stream while the mock is sleeping.
        }
      },
    }),
    {
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
    },
  );
}

async function readEvents(stream) {
  const reader = stream.getReader();
  const parser = new ServerSentEventParser();
  const events = [];
  const startedAt = Date.now();
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      const tail = decoder.decode();
      if (tail) {
        const batch = parser.push(tail);
        events.push(...batch.events);
      }
      events.push(...parser.finish().events);
      break;
    }
    const batch = parser.push(
      decoder.decode(value, { stream: true }),
    );
    for (const event of batch.events) {
      events.push({ ...event, receivedAt: Date.now() - startedAt });
    }
  }
  return { events, elapsedMs: Date.now() - startedAt };
}

function eventPayload(events, name) {
  return events
    .filter((event) => event.event === name)
    .map((event) => JSON.parse(event.data));
}

function successfulSse() {
  return [
    ": keep-alive\n\n",
    sse("data", {
      id: "chatcmpl-mock",
      object: "chat.completion.chunk",
      choices: [
        {
          index: 0,
          delta: { reasoning_content: "先分析定义。" },
          finish_reason: null,
        },
      ],
    }),
    "\n",
    sse("data", {
      id: "chatcmpl-mock",
      object: "chat.completion.chunk",
      choices: [
        {
          index: 0,
          delta: { content: "机器学习是一类" },
          finish_reason: null,
        },
      ],
    }),
    sse("data", {
      id: "chatcmpl-mock",
      object: "chat.completion.chunk",
      choices: [
        {
          index: 0,
          delta: { content: "从数据中学习规律的方法。" },
          finish_reason: null,
        },
      ],
    }),
    sse("data", {
      id: "chatcmpl-mock",
      object: "chat.completion.chunk",
      choices: [
        {
          index: 0,
          delta: {},
          finish_reason: "stop",
        },
      ],
    }),
    "data: [DONE]\n\n",
  ].join("");
}

function createMock({
  remaining = 12,
  chat,
  name = "zhida",
} = {}) {
  const stats = {
    quotaCalls: 0,
    chatCalls: 0,
    lastBody: null,
    lastHeaders: null,
    aborted: 0,
  };
  const fetchImpl = async (url, init = {}) => {
    const target = new URL(String(url));
    if (target.pathname === "/api/v1/quota") {
      stats.quotaCalls += 1;
      return quotaResponse(
        typeof remaining === "function" ? remaining(stats) : remaining,
      );
    }
    if (target.pathname === "/v1/chat/completions") {
      stats.chatCalls += 1;
      stats.lastHeaders = init.headers;
      stats.lastBody = JSON.parse(String(init.body));
      if (init.signal) {
        init.signal.addEventListener(
          "abort",
          () => {
            stats.aborted += 1;
          },
          { once: true },
        );
      }
      return chat({ stats, init });
    }
    throw new Error(`unexpected mock URL ${target.pathname} (${name})`);
  };
  return { fetchImpl, stats };
}

async function expectZhidaCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof ZhidaError);
    assert.equal(error.code, code);
    return true;
  });
}

async function main() {
  process.env.ZHIHU_ACCESS_SECRET = "phase-four-test-secret";
  delete process.env.ZHIHU_API_BASE_URL;

  assert.deepEqual([...ZHIDA_MODELS], [
    "zhida-fast-1p5",
    "zhida-thinking-1p5",
    "zhida-agent",
  ]);

  const parser = new ServerSentEventParser();
  const source = [
    ": keep-alive\r\n\r\n",
    "event: probe\r\n",
    "data: {\"text\":\"跨",
    "块\"}\r\n\r\n",
  ].join("");
  const parsed = [];
  for (let index = 0; index < source.length; index += 3) {
    parsed.push(...parser.push(source.slice(index, index + 3)).events);
  }
  parsed.push(...parser.finish().events);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].event, "probe");
  assert.deepEqual(JSON.parse(parsed[0].data), { text: "跨块" });

  const successMock = createMock({
    chat: () =>
      timelineResponse([
        {
          delayMs: 10,
          text: [
            ": keep-alive\n\n",
            sse("data", {
              id: "chatcmpl-mock",
              object: "chat.completion.chunk",
              choices: [
                {
                  index: 0,
                  delta: { reasoning_content: "先分析定义。" },
                  finish_reason: null,
                },
              ],
            }),
            sse("data", {
              id: "chatcmpl-mock",
              object: "chat.completion.chunk",
              choices: [
                {
                  index: 0,
                  delta: { content: "机器学习是一类" },
                  finish_reason: null,
                },
              ],
            }),
          ].join(""),
          splitAt: 11,
        },
        {
          delayMs: 55,
          text: sse("data", {
            id: "chatcmpl-mock",
            object: "chat.completion.chunk",
            choices: [
              {
                index: 0,
                delta: { content: "从数据中学习规律的方法。" },
                finish_reason: null,
              },
            ],
          }),
        },
        {
          delayMs: 55,
          text: [
            sse("data", {
              id: "chatcmpl-mock",
              object: "chat.completion.chunk",
              choices: [
                {
                  index: 0,
                  delta: {},
                  finish_reason: "stop",
                },
              ],
            }),
            "data: [DONE]\n\n",
          ].join(""),
        },
      ]),
  });
  const service = createZhidaService({
    fetchImpl: successMock.fetchImpl,
    connectTimeoutMs: 300,
    streamIdleTimeoutMs: 250,
    streamTotalTimeoutMs: 1500,
    createRequestId: () => "req-success",
  });

  const first = await service.stream({ query: "机器学习" });
  assert.equal(first.cached, false);
  assert.equal(successMock.stats.lastBody.model, "zhida-agent");
  assert.deepEqual(Object.keys(successMock.stats.lastBody).sort(), [
    "messages",
    "model",
    "stream",
  ]);
  assert.equal(successMock.stats.lastBody.stream, true);
  assert.equal(
    String(successMock.stats.lastHeaders.Authorization),
    "Bearer phase-four-test-secret",
  );
  const firstRead = await readEvents(first.body);
  const firstMeta = eventPayload(firstRead.events, "meta");
  const firstReasoning = eventPayload(firstRead.events, "reasoning");
  const firstDeltas = eventPayload(firstRead.events, "delta");
  const firstDone = eventPayload(firstRead.events, "done");
  assert.equal(firstMeta[0].status, "generating");
  assert.equal(firstMeta[0].cached, false);
  assert.equal(firstReasoning[0].text, "先分析定义。");
  assert.equal(firstDeltas.length, 2);
  assert.equal(
    firstDeltas.map((item) => item.text).join(""),
    "机器学习是一类从数据中学习规律的方法。",
  );
  assert.equal(firstDone[0].finishReason, "stop");
  assert.equal(firstDone[0].cached, false);
  const firstDeltaEvent = firstRead.events.find(
    (event) => event.event === "delta",
  );
  const doneEvent = firstRead.events.find(
    (event) => event.event === "done",
  );
  assert.ok(firstDeltaEvent.receivedAt < doneEvent.receivedAt);
  assert.ok(
    doneEvent.receivedAt - firstDeltaEvent.receivedAt >= 50,
    "首字必须明显早于流结束，不能整段缓冲后一次返回",
  );
  assert.ok(
    !JSON.stringify(firstRead.events).includes("phase-four-test-secret"),
    "响应事件不得包含 Access Secret",
  );

  const chatCallsAfterSuccess = successMock.stats.chatCalls;
  const cacheResult = await service.stream({
    query: "  机器学习  ",
    model: "zhida-agent",
  });
  assert.equal(cacheResult.cached, true);
  const cacheRead = await readEvents(cacheResult.body);
  assert.equal(eventPayload(cacheRead.events, "meta")[0].status, "cache_hit");
  assert.equal(eventPayload(cacheRead.events, "done")[0].cached, true);
  assert.equal(successMock.stats.chatCalls, chatCallsAfterSuccess);

  const concurrentMock = createMock({
    chat: () =>
      streamingResponse(successfulSse(), {
        delayMs: 80,
        closeAfterMs: 120,
      }),
  });
  const concurrentService = createZhidaService({
    fetchImpl: concurrentMock.fetchImpl,
    streamIdleTimeoutMs: 600,
  });
  const inFlight = await concurrentService.stream({
    query: "神经网络",
    model: "zhida-thinking-1p5",
  });
  await expectZhidaCode(
    concurrentService.stream({
      query: "神经网络",
      model: "zhida-thinking-1p5",
    }),
    "GENERATION_IN_PROGRESS",
  );
  assert.equal(concurrentMock.stats.chatCalls, 1);
  await readEvents(inFlight.body);

  const zeroMock = createMock({ remaining: 0 });
  const zeroService = createZhidaService({
    fetchImpl: zeroMock.fetchImpl,
  });
  await expectZhidaCode(
    zeroService.stream({ query: "关联规则", model: "zhida-fast-1p5" }),
    "QUOTA_EXCEEDED",
  );
  assert.equal(zeroMock.stats.chatCalls, 0);

  const authMock = createMock({
    chat: () =>
      jsonFailure(
        401,
        "invalid_api_key",
        "invalid access secret",
        "authentication_error",
      ),
  });
  const authService = createZhidaService({ fetchImpl: authMock.fetchImpl });
  await expectZhidaCode(
    authService.stream({ query: "教育技术", model: "zhida-fast-1p5" }),
    "AUTH_INVALID",
  );

  const rateMock = createMock({
    remaining: (stats) => (stats.quotaCalls === 1 ? 1 : 1),
    chat: () =>
      jsonFailure(429, "rate_limit_exceeded", "too many requests", "rate_limit"),
  });
  const rateService = createZhidaService({ fetchImpl: rateMock.fetchImpl });
  await expectZhidaCode(
    rateService.stream({ query: "人工智能", model: "zhida-fast-1p5" }),
    "RATE_LIMIT",
  );

  const streamErrorMock = createMock({
    chat: () =>
      streamingResponse(
        [
          sse("data", {
            id: "chatcmpl-error",
            choices: [
              {
                delta: { content: "已收到一部分。" },
                finish_reason: null,
              },
            ],
          }),
          sse("data", {
            id: "chatcmpl-error",
            choices: [{ delta: {}, finish_reason: "error" }],
            error: {
              message: "Internal server error",
              type: "server_error",
              code: "internal_error",
            },
          }),
          "data: [DONE]\n\n",
        ].join(""),
        { closeAfterMs: 20 },
      ),
  });
  const streamErrorService = createZhidaService({
    fetchImpl: streamErrorMock.fetchImpl,
  });
  const streamErrorResult = await streamErrorService.stream({
    query: "神经网络",
    model: "zhida-agent",
  });
  const streamErrorRead = await readEvents(streamErrorResult.body);
  const streamErrors = eventPayload(streamErrorRead.events, "error");
  assert.equal(streamErrors[0].code, "STREAM_ERROR");
  assert.equal(streamErrors[0].partial, true);
  assert.equal(eventPayload(streamErrorRead.events, "done").length, 0);

  const noDoneWithFinishMock = createMock({
    chat: () =>
      streamingResponse(
        [
          sse("data", {
            choices: [
              {
                delta: { content: "有结束原因但无 DONE。" },
                finish_reason: null,
              },
            ],
          }),
          sse("data", {
            choices: [{ delta: {}, finish_reason: "stop" }],
          }),
        ].join(""),
        { closeAfterMs: 10 },
      ),
  });
  const noDoneWithFinishService = createZhidaService({
    fetchImpl: noDoneWithFinishMock.fetchImpl,
  });
  const noDoneWithFinish = await noDoneWithFinishService.stream({
    query: "案例探索",
    model: "zhida-agent",
  });
  const noDoneWithFinishRead = await readEvents(noDoneWithFinish.body);
  assert.equal(eventPayload(noDoneWithFinishRead.events, "done").length, 1);

  const abruptMock = createMock({
    chat: () =>
      streamingResponse(
        sse("data", {
          choices: [
            {
              delta: { content: "没有完成标记。" },
              finish_reason: null,
            },
          ],
        }),
        { closeAfterMs: 10 },
      ),
  });
  const abruptService = createZhidaService({
    fetchImpl: abruptMock.fetchImpl,
  });
  const abrupt = await abruptService.stream({
    query: "完整性问题",
    model: "zhida-agent",
  });
  const abruptRead = await readEvents(abrupt.body);
  assert.equal(
    eventPayload(abruptRead.events, "error")[0].code,
    "STREAM_INCOMPLETE",
  );

  const timeoutMock = createMock({
    chat: ({ init }) =>
      streamingResponse(": keep-alive\n\n", {
        delayMs: 5,
        closeAfterMs: 5000,
        signal: init.signal,
      }),
  });
  const timeoutService = createZhidaService({
    fetchImpl: timeoutMock.fetchImpl,
    streamIdleTimeoutMs: 45,
    streamTotalTimeoutMs: 500,
  });
  const timeout = await timeoutService.stream({
    query: "超时测试",
    model: "zhida-agent",
  });
  const timeoutRead = await readEvents(timeout.body);
  assert.equal(eventPayload(timeoutRead.events, "error")[0].code, "TIMEOUT");

  let cancelObserved = false;
  const cancelMock = createMock({
    chat: ({ init }) => {
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              sse("data", {
                choices: [
                  {
                    delta: { content: "取消前的片段。" },
                    finish_reason: null,
                  },
                ],
              }),
            ),
          );
          init.signal?.addEventListener(
            "abort",
            () => {
              cancelObserved = true;
              try {
                controller.close();
              } catch {
                // Stream is already closed by cancellation.
              }
            },
            { once: true },
          );
        },
      });
      return new Response(body, {
        headers: { "Content-Type": "text/event-stream" },
      });
    },
  });
  const cancelService = createZhidaService({
    fetchImpl: cancelMock.fetchImpl,
    streamIdleTimeoutMs: 500,
  });
  const cancellable = await cancelService.stream({
    query: "取消测试",
    model: "zhida-fast-1p5",
  });
  const cancelReader = cancellable.body.getReader();
  await cancelReader.read();
  await cancelReader.cancel();
  await sleep(20);
  assert.equal(cancelObserved, true);

  console.log(
    JSON.stringify(
      {
        result: "phase four zhida mock checks passed",
        models: [...ZHIDA_MODELS],
        firstDeltaMs: firstDeltaEvent.receivedAt,
        doneMs: doneEvent.receivedAt,
        cacheReplay: true,
        duplicateStatus: "GENERATION_IN_PROGRESS",
        quotaBlockedBeforeUpstream: true,
        coverage: [
          "chunk-boundaries",
          "heartbeat",
          "reasoning",
          "multiple-deltas",
          "stream-error",
          "no-DONE-with-finish",
          "abrupt-without-DONE",
          "timeout",
          "cancel",
          "cache-replay",
          "auth",
          "rate-limit",
          "quota-zero",
        ],
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
