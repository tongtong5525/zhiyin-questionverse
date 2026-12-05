/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");

const baseUrl =
  process.env.QUESTIONVERSE_REAL_TEST_BASE || "http://127.0.0.1:3018";
const query = "机器学习";
const questionId = "00040f81-cab7-4366-b2cc-ce68120c7f5e";

async function main() {
  const startedAt = Date.now();
  const response = await fetch(`${baseUrl}/api/zhihu/zhida`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      model: "zhida-agent",
      questionId,
    }),
    cache: "no-store",
  });

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream")) {
    const payload = await response.json();
    console.log(
      JSON.stringify(
        {
          result: "real upstream request returned a non-stream response",
          requestsSent: 1,
          httpStatus: response.status,
          contentType,
          payload,
        },
        null,
        2,
      ),
    );
    process.exitCode = 1;
    return;
  }

  assert.equal(response.ok, true);
  assert.ok(response.body, "真实直答响应必须有可读取流");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let firstDeltaMs = null;
  let doneMs = null;
  let content = "";
  let reasoning = "";
  let eventCount = 0;
  let errorEvent = null;
  const eventTypes = new Set();

  function consumeBlock(block) {
    const eventName =
      block
        .split("\n")
        .find((line) => line.startsWith("event:"))
        ?.slice(6)
        .trim() ?? "message";
    const data = block
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) return;
    eventCount += 1;
    eventTypes.add(eventName);
    const payload = JSON.parse(data);
    if (eventName === "delta") {
      content += payload.text ?? "";
      if (firstDeltaMs === null) firstDeltaMs = Date.now() - startedAt;
    } else if (eventName === "reasoning") {
      reasoning += payload.text ?? "";
    } else if (eventName === "done") {
      doneMs = Date.now() - startedAt;
    } else if (eventName === "error") {
      errorEvent = payload;
    }
  }

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    while (true) {
      const boundary = buffer.indexOf("\n\n");
      if (boundary < 0) break;
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      if (!block.trim() || block.trim().startsWith(":")) continue;
      consumeBlock(block);
    }
  }
  const tail = (buffer + decoder.decode()).trim();
  if (tail) consumeBlock(tail);

  const result = {
    result: errorEvent
      ? "real stream returned a visible error"
      : doneMs !== null && content
        ? "real zhida-agent stream completed"
        : "real stream ended without a complete answer",
    requestsSent: 1,
    httpStatus: response.status,
    contentType,
    model: "zhida-agent",
    stream: true,
    eventCount,
    eventTypes: [...eventTypes],
    firstDeltaMs,
    doneMs,
    firstToDoneMs:
      firstDeltaMs !== null && doneMs !== null ? doneMs - firstDeltaMs : null,
    contentChars: content.length,
    reasoningChars: reasoning.length,
    contentPreview: content.slice(0, 500),
    errorEvent,
  };
  console.log(JSON.stringify(result, null, 2));

  if (errorEvent || doneMs === null || !content) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
