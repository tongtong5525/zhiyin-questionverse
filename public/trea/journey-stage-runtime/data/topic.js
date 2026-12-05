const params = new URLSearchParams(window.location.search);
const query = params.get("q")?.trim() || "";
const requestedQuestionId = params.get("questionId")?.trim() || "";

const loading = document.createElement("div");
loading.className = "trea-boot-loading";
loading.innerHTML =
  '<div><span></span><strong>正在整理本次探索</strong><small>加载真实来源、观点与时间线索</small></div>';
document.body.appendChild(loading);

async function loadTopic() {
  const url = new URL("/api/trea-journey", window.location.origin);
  if (query) url.searchParams.set("q", query);
  if (requestedQuestionId) url.searchParams.set("questionId", requestedQuestionId);
  if (params.get("refresh") === "1") url.searchParams.set("refresh", "1");

  const response = await fetch(url, { cache: "no-store" });
  const payload = await response.json();
  if (!response.ok || !payload.ok) {
    throw new Error(payload?.error?.message || "当前话题来源暂时不可用。");
  }
  if (!payload.questionId) {
    throw new Error("当前问题缺少真实 questionId，请从问题入口重新打开。");
  }
  if (
    requestedQuestionId &&
    payload.questionId.toLowerCase() !== requestedQuestionId.toLowerCase()
  ) {
    throw new Error("当前问题的 questionId 校验失败，请从问题入口重新打开。");
  }
  if (payload.warning) {
    payload.topic.notice = payload.warning;
  }
  return payload.topic;
}

function showFailure(message) {
  loading.className = "trea-boot-error";
  loading.innerHTML = `
    <div>
      <span>SOURCE UNAVAILABLE</span>
      <h1>暂时无法建立本次探索</h1>
      <p>${escapeHTML(message)}</p>
      <button type="button" data-retry>重新检索</button>
    </div>`;
  loading.querySelector("[data-retry]")?.addEventListener("click", () => {
    window.location.reload();
  });
}

function escapeHTML(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

let topic;
try {
  topic = await loadTopic();
  loading.remove();
} catch (error) {
  showFailure(error instanceof Error ? error.message : String(error));
  throw error;
}

export { topic };

export const evidenceLabels = {
  "source-explanation": {
    text: "来源提出解释 · 待独立核验",
    cls: "source-explanation",
  },
  "multi-source-mention": {
    text: "多来源提及 · 不等于已核实",
    cls: "multi-source-mention",
  },
  "independent-support": {
    text: "独立支持 · 已完成核验",
    cls: "independent-support",
  },
  pending: { text: "待核验", cls: "pending" },
  insufficient: { text: "证据不足", cls: "insufficient" },
};

export function getFactor(id) {
  return topic.factors.find((factor) => factor.id === id);
}

export function getViewpoint(id) {
  return topic.viewpoints.find((viewpoint) => viewpoint.id === id);
}

export function getComparison(a, b) {
  return topic.comparisons[`${a}|${b}`] || topic.comparisons[`${b}|${a}`];
}
