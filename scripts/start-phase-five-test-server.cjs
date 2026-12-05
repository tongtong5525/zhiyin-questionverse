/* eslint-disable @typescript-eslint/no-require-imports */
const { spawn } = require("node:child_process");
const path = require("node:path");

const root = path.join(__dirname, "..");
const nextBin = path.join(
  root,
  "node_modules",
  "next",
  "dist",
  "bin",
  "next",
);
const child = spawn(process.execPath, [nextBin, "start"], {
  cwd: root,
  env: {
    ...process.env,
    PORT: process.env.PHASE_FIVE_PORT || "3018",
    ZHIHU_API_BASE_URL:
      process.env.PHASE_FIVE_ZHIDA_MOCK ||
      "http://127.0.0.1:3998",
    ZHIHU_ZHIDA_STREAM_IDLE_TIMEOUT_MS:
      process.env.PHASE_FIVE_ZHIDA_IDLE_TIMEOUT_MS || "1500",
    ZHIHU_ZHIDA_QUOTA_TTL_MS:
      process.env.PHASE_FIVE_ZHIDA_QUOTA_TTL_MS || "100",
  },
  stdio: "inherit",
  windowsHide: true,
});

function stop(signal) {
  if (!child.killed) child.kill(signal);
}

process.on("SIGINT", () => stop("SIGINT"));
process.on("SIGTERM", () => stop("SIGTERM"));
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 0);
});
