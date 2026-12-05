import { appendJourneyQuestion } from "./journey-query";
import {
  buildTimeNodeHistory,
  type TimeNodeArchive,
  type TimeNodeGap,
  type TimeNodeHistory,
  type TimeNodeVoice,
} from "./time-node-history-data";
import type {
  ChronoNode,
  ChronoTimeline,
} from "./time-machine-timeline";

const voiceDevices = [
  "mic",
  "gramophone",
  "radio",
  "phone",
  "headphones",
  "recorder",
] as const;

const gapKeys = {
  "ignored-condition": "A1",
  unanswered: "B1",
  "follow-up": "C1",
  "other-side": "D1",
} as const;

function numberLabel(index: number) {
  return String(index + 1).padStart(2, "0");
}

function sceneNode(node: ChronoNode, history: TimeNodeHistory) {
  const signals = history.scene.signals.slice(0, 3);
  return {
    id: node.id,
    year: node.year,
    label: signals[0] ?? node.monthDay,
    era: node.year,
    date: node.dateLabel,
    place: `知乎公开页面 · ${node.contentType ?? "公开内容"}`,
    desc: node.excerpt,
    facts: [
      `${node.author} · ${node.authorBadge ?? "身份未标注"}`,
      `时间口径 · ${history.scene.timeBasis}（不是事件发生时间）`,
      history.scene.recordContext,
      signals.length > 0
        ? `讨论线索 · ${signals.join("、")}`
        : history.scene.evidenceScope,
    ],
    src: `来源 · ${node.author} · 来源发布时间 ${node.dateLabel}`,
    url: node.url,
    objs: {
      watch: [
        "来源时间坐标",
        `${node.title}。${node.excerpt}`,
        `${node.author} · ${node.dateLabel}`,
      ],
      lamp: [
        "证据边界",
        history.scene.evidenceScope,
        history.scene.recordContext,
      ],
      facade: [
        "讨论线索",
        signals.length > 0
          ? signals.join("、")
          : "当前来源没有形成稳定的讨论主题。",
        `由 ${node.url ? "可回查原文" : "现有摘要"}整理`,
      ],
    },
  };
}

function voiceNode(voice: TimeNodeVoice, index: number) {
  return {
    id: voice.sourceId,
    key: voiceDevices[index % voiceDevices.length],
    icon: voiceDevices[index % voiceDevices.length],
    label: voice.lens,
    type: `${voice.audienceLabel} · ${voice.contentType}`,
    short: voice.author,
    quote: voice.excerpt,
    meta: [
      ["讲述者", voice.author],
      ["身份", voice.authorRole],
      ["来源发布时间", voice.dateLabel],
    ],
    bg:
      `资料形态：${voice.contentType} · ${voice.excerptBasis}；` +
      `${voice.analysisBasis} · ${voice.titleBasis}`,
    why: `这条来源用于核对“${voice.lens}”判断如何形成；观点主题来自摘要整理，原文保持原样。`,
    src: `来源 · ${voice.author} · ${voice.dateLabel}`,
    url: voice.url,
    audio: "无音频原件 · 以文字与波形示意",
  };
}

function sourceArchiveItem(
  archive: TimeNodeArchive,
  slot: {
    key: string;
    cat: string;
    el: string;
    kicker: string;
  },
  index: number,
) {
  return {
    key: slot.key,
    cat: slot.cat,
    el: slot.el,
    kicker: slot.kicker,
    no: `知-${numberLabel(index)}`,
    title: archive.title,
    sub: `${archive.author} · ${archive.formatLabel}`,
    year: archive.dateLabel,
    from:
      `${archive.contentType} · ${archive.recordBasis}；` +
      `${archive.analysisBasis}`,
    abs: archive.recordedWhat,
    kw: [
      archive.formatLabel,
      archive.recordBasis,
      archive.analysisBasis,
      archive.authorRole,
    ],
    url: archive.url,
  };
}

function emptyArchiveItem(
  slot: {
    key: string;
    cat: string;
    el: string;
    kicker: string;
  },
  title: string,
) {
  return {
    key: slot.key,
    cat: slot.cat,
    el: slot.el,
    kicker: `资料缺口 · ${slot.kicker}`,
    no: "未收录",
    title,
    sub: "当前检索结果没有可核验原件",
    year: "未收录",
    from: "知乎文字来源之外尚未发现可靠原件",
    abs:
      "当前检索主要获得知乎问答和文章。这里保留资料缺口，不展示替代图片，也不把文字摘要伪装成历史照片、影像或档案原件。",
    kw: ["资料缺口", "待核验", slot.kicker],
    url: "",
  };
}

function archiveItems(archives: TimeNodeArchive[]) {
  const article = archives.find((item) => item.format === "article");
  const answer = archives.find((item) => item.format === "answer");
  const professional = archives.find((item) => item.format === "professional");
  let sourceIndex = 0;
  const toSource = (
    archive: TimeNodeArchive | undefined,
    slot: {
      key: string;
      cat: string;
      el: string;
      kicker: string;
    },
  ) => {
    if (!archive) return null;
    sourceIndex += 1;
    return sourceArchiveItem(archive, slot, sourceIndex);
  };

  return [
    toSource(article, {
      key: "book",
      cat: "doc",
      el: "iBook",
      kicker: "长文档案",
    }) ??
      emptyArchiveItem(
        {
          key: "book",
          cat: "doc",
          el: "iBook",
          kicker: "长文档案",
        },
        "当前节点未检索到可核验长文",
      ),
    toSource(answer, {
      key: "paper",
      cat: "paper",
      el: "iPaper",
      kicker: "问答记录",
    }) ??
      emptyArchiveItem(
        {
          key: "paper",
          cat: "paper",
          el: "iPaper",
          kicker: "问答记录",
        },
        "当前节点未检索到可回查问答",
      ),
    emptyArchiveItem(
      {
        key: "photo",
        cat: "photo",
        el: "iPhoto",
        kicker: "历史照片",
      },
      "当前节点未检索到可核验历史照片",
    ),
    toSource(professional, {
      key: "doc",
      cat: "doc",
      el: "iDoc",
      kicker: "专业发言",
    }) ??
      emptyArchiveItem(
        {
          key: "doc",
          cat: "doc",
          el: "iDoc",
          kicker: "专业发言",
        },
        "当前节点未检索到专业身份发言",
      ),
    emptyArchiveItem(
      {
        key: "film",
        cat: "film",
        el: "iFilm",
        kicker: "历史影像",
      },
      "当前节点未检索到可核验历史影像",
    ),
  ];
}

function gapEntry(gap: TimeNodeGap, index: number) {
  const key =
    gapKeys[gap.kind] ??
    `${String.fromCharCode(65 + Math.min(index, 3))}1`;
  return [
    key,
    {
      id: gap.id,
      dir: `${key.charAt(0)} · ${gap.kindLabel}`,
      no: numberLabel(index),
      title: gap.title,
      relation: gap.relation,
      why: gap.why || gap.question,
      have:
        gap.evidenceSummary && gap.evidenceSummary !== "当前节点没有可直接关联的原文。"
          ? [gap.evidenceSummary]
          : ["当前节点尚无可直接关联的原文。"],
      lack: [gap.missingEvidence],
      next: gap.nextQuestion,
    },
  ] as const;
}

export type TraeEpochPayload = {
  __zhiyinTrae: true;
  question: string;
  questionId?: string;
  sourceLabel: string;
  links: {
    timeMachine: string;
    factors: string;
  };
  scene1: {
    selectedIndex: number;
    rangeLabel: string;
    lead: string;
    nodes: ReturnType<typeof sceneNode>[];
  };
  scene2: {
    lead: string;
    voices: ReturnType<typeof voiceNode>[];
  };
  scene3: {
    lead: string;
    categories: Record<string, { label: string; count: number }>;
    items: ReturnType<typeof sourceArchiveItem>[];
  };
  scene4: {
    selectedKey: string;
    lead: string;
    gaps: Record<string, ReturnType<typeof gapEntry>[1]>;
  };
};

export function buildTraeEpochPayload({
  timeline,
  question,
  questionId,
  selectedIndex,
  sourceLabel,
}: {
  timeline: ChronoTimeline;
  question: string;
  questionId?: string;
  selectedIndex: number;
  sourceLabel: string;
}): TraeEpochPayload {
  const referenceNodes = timeline.archiveNodes ?? timeline.nodes;
  const histories = timeline.nodes.map((node) =>
    buildTimeNodeHistory({
      node,
      nodes: timeline.nodes,
      referenceNodes,
      question,
      timelineSource: timeline.source,
    }),
  );
  const safeIndex = Math.max(
    0,
    Math.min(timeline.nodes.length - 1, selectedIndex),
  );
  const selectedHistory = histories[safeIndex];
  const voices = selectedHistory.voices.slice(0, 6).map(voiceNode);
  const gaps = selectedHistory.gaps.map(gapEntry);
  const categories = {
    paper: {
      label: "问答记录",
      count: selectedHistory.archives.filter(
        (item) => item.format === "answer",
      ).length,
    },
    photo: { label: "历史照片", count: 0 },
    doc: {
      label: "长文与发言",
      count: selectedHistory.archives.filter(
        (item) => item.format !== "answer",
      ).length,
    },
    film: { label: "历史影像", count: 0 },
  };

  return {
    __zhiyinTrae: true,
    question,
    questionId,
    sourceLabel,
    links: {
      timeMachine: appendJourneyQuestion(
        "/question/postgrad-or-job/time-machine",
        question,
        questionId,
      ),
      factors: appendJourneyQuestion(
        "/question/postgrad-or-job/factors",
        question,
        questionId,
      ),
    },
    scene1: {
      selectedIndex: safeIndex,
      rangeLabel: `${timeline.rangeStart} — ${timeline.rangeEnd}`,
      lead:
        `回到“${question}”的来源时刻，查看记录者、公开场域与证据边界。` +
        ` 当前展示 ${timeline.nodes.length} 个来源时间节点。`,
      nodes: timeline.nodes.map((node, index) =>
        sceneNode(node, histories[index]),
      ),
    },
    scene2: {
      lead: `当前节点汇集 ${selectedHistory.voices.length} 条可回查来源，按来源身份与公开表达区分；观点主题仅用于导航，原文保持原样。`,
      voices,
    },
    scene3: {
      lead:
        `当前节点收录 ${selectedHistory.archives.length} 份可回查资料。` +
        "报纸、照片与影像没有可靠原件时保持空缺。",
      categories,
      items: archiveItems(selectedHistory.archives),
    },
    scene4: {
      selectedKey: gaps[0]?.[0] ?? "",
      lead: `资料没有说完的地方，继续拆成 ${selectedHistory.gaps.length} 个可核验问题；每个问题都从现有来源出发。`,
      gaps: Object.fromEntries(gaps),
    },
  };
}
