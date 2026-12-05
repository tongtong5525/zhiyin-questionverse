import {
  compareJourneyViewpoints,
  type JourneyFactor,
  type JourneyGap,
  type JourneyViewpoint,
  type LiveJourneyModel,
} from "./live-journey-model";

type TreaSource = {
  org: string;
  kind: string;
  title: string;
  year: string;
  url: string;
  excerpt: string;
};

type TreaComparisonDimension = {
  lede: string;
  a: string;
  b: string;
};

const factorPositions = [
  { theta: 0.35, phi: 1.02, weight: 1 },
  { theta: 1.75, phi: 0.82, weight: 1.1 },
  { theta: 3.05, phi: 1.18, weight: 0.85 },
  { theta: 4.35, phi: 0.95, weight: 0.9 },
  { theta: 5.55, phi: 1.32, weight: 0.75 },
];

function evidenceLevel(factor: JourneyFactor) {
  return factor.evidenceStatus;
}

function sourceHeadline(value: string) {
  const normalized = value.replace(/\s+/g, " ").trim();
  const firstSentence =
    normalized.split(/(?<=[。！？!?])/u)[0]?.trim() || normalized;
  return firstSentence.length > 58
    ? `${firstSentence.slice(0, 58).trimEnd()}…`
    : firstSentence;
}

function sourceAbstract(value: string) {
  const normalized = value.replace(/\s+/g, " ").trim();
  const firstSentence =
    normalized.split(/(?<=[。！？!?])/u)[0]?.trim() || normalized;
  const remainder = normalized.slice(firstSentence.length).trim();
  if (remainder.length >= 24) return remainder;
  return normalized.length > 68 ? `${normalized.slice(0, 68)}…` : normalized;
}

function factorSources(model: LiveJourneyModel, factor: JourneyFactor) {
  return sourcesForIds(model, factor.evidenceIds);
}

function sourcesForIds(model: LiveJourneyModel, evidenceIds: string[]) {
  return model.sources
    .filter((source) => evidenceIds.includes(source.id))
    .slice(0, 2)
    .map<TreaSource>((source) => ({
      org: source.authorRole || source.author,
      kind: source.contentType,
      title: source.title,
      year: source.dateLabel,
      url: source.url,
      excerpt: source.excerpt,
    }));
}

function comparisonDimensions(
  left: JourneyViewpoint,
  right: JourneyViewpoint,
) {
  const analysis = compareJourneyViewpoints(left, right);
  const dims: Record<string, TreaComparisonDimension> = {
    divide: {
      lede:
        analysis.type === "shared-focus"
          ? "两条来源进入同一议题，但本次只比较摘要呈现出的关注重点。"
          : "两条来源的差异首先来自关注对象与分析重点。",
      a: `${left.lens}：${analysis.coreDivergence}`,
      b: `${right.lens}：${analysis.stanceDifference}`,
    },
    common: {
      lede: analysis.sharedBasis,
      a: `${left.author} 的来源涉及：${left.tags.join("、") || "公开叙述"}。`,
      b: `${right.author} 的来源涉及：${right.tags.join("、") || "公开叙述"}。`,
    },
    evidence: {
      lede: "两条来源依据的是本次检索中的公开摘要与原文入口。",
      a: `${left.sourceTitle}（${left.dateLabel}，${left.contentType}）`,
      b: `${right.sourceTitle}（${right.dateLabel}，${right.contentType}）`,
    },
    stance: {
      lede: "立场标签由摘要关键词辅助归纳，仍需回到原文核对。",
      a: left.stanceLabel,
      b: right.stanceLabel,
    },
    limits: {
      lede: analysis.limitations,
      a: "单条公开回答不能代表作者完整立场。",
      b: "单条公开回答不能代表群体意见或事实裁决。",
    },
  };

  return {
    conflict: false,
    verdict: analysis.coreDivergence,
    dims,
  };
}

function gapRefs(model: LiveJourneyModel, gap: JourneyGap) {
  const refs = model.factors
    .map((factor, index) => ({ factor, index }))
    .filter(({ factor }) =>
      factor.evidenceIds.some((id) => gap.evidenceIds.includes(id)),
    )
    .slice(0, 2)
    .map(({ index }) => `f${index + 1}`);
  return refs;
}

export function buildTreaJourneyTopic(model: LiveJourneyModel) {
  const factors = model.factors.slice(0, 5);
  const factorIdMap = new Map(
    factors.map((factor, index) => [factor.id, `f${index + 1}`]),
  );
  const mappedRelations = model.factorRelations
    .map((relation) => ({
      relation,
      from: factorIdMap.get(relation.from),
      to: factorIdMap.get(relation.to),
    }))
    .filter((entry) => Boolean(entry.from && entry.to))
    .slice(0, 6);
  const treaRelations = mappedRelations.map(({ relation, from, to }, index) => ({
    id: `r${index + 1}`,
    sourceNodeId: from!,
    targetNodeId: to!,
    relationType: relation.relationType,
    explanation: relation.explanation,
    mechanism: relation.mechanism,
    evidence: relation.evidence,
    limitations: relation.limitations,
    sources: sourcesForIds(model, relation.evidenceIds),
    originalId: relation.id,
  }));
  const relationIdMap = new Map(
    treaRelations.map((relation) => [relation.originalId, relation.id]),
  );
  const viewpoints = model.viewpoints;
  const viewpointIdMap = new Map(
    viewpoints.map((viewpoint, index) => [
      viewpoint.id,
      `vp${index + 1}`,
    ]),
  );
  const treaFactors = factors.map((factor, index) => {
    const position = factorPositions[index] ?? factorPositions[0];
    return {
      id: `f${index + 1}`,
      category: factor.categoryLabel,
      title: factor.title,
      summary: factor.summary,
      explanation: factor.definition,
      mechanism: factor.mechanism,
      limitations: `${factor.consequence} ${factor.caution}`,
      evidenceLevel: evidenceLevel(factor),
      evidence: {
        claim: factor.definition,
        detail: factor.evidence,
      },
      sources: factorSources(model, factor),
      related: factor.related
        .map((id) => factorIdMap.get(id))
        .filter((id): id is string => Boolean(id)),
      relations: model.factorRelations
        .filter(
          (relation) =>
            relation.from === factor.id || relation.to === factor.id,
        )
        .map((relation) => relationIdMap.get(relation.id))
        .filter((id): id is string => Boolean(id)),
      position: {
        theta: position.theta,
        phi: position.phi,
      },
      weight: position.weight,
      evidenceBasis: {
        sourceClaim: factor.summary,
        systemSummary: factor.definition,
        independentEvidence:
          factor.evidenceStatus === "independent-support"
            ? factor.evidence
            : "本次检索未纳入可独立复核的实验、正式调查或统计资料；以下仅为来源表达与系统阅读归纳。",
      },
    };
  });
  const treaViewpoints = viewpoints.map((viewpoint, index) => {
    const source = model.sources.find(
      (item) => item.id === viewpoint.sourceId,
    );
    return {
      id: `vp${index + 1}`,
      side: index === 0 ? "gold" : "violet",
      short: viewpoint.author,
      stance: viewpoint.stanceLabel.replace("（AI整理）", ""),
      author: viewpoint.author,
      org: viewpoint.contentType,
      year: viewpoint.dateLabel,
      headline: sourceHeadline(viewpoint.excerpt),
      abstract: sourceAbstract(viewpoint.excerpt),
      fullText: viewpoint.fullExcerpt,
      coreClaim: viewpoint.title,
      evidenceBasis: `${viewpoint.contentType} · ${viewpoint.sourceTitle}`,
      limitation:
        "当前比较基于检索摘要与公开来源入口，不能代替完整原文；摘要可能省略上下文。",
      sourceType: viewpoint.contentType,
      authorRole: source?.authorRole ?? viewpoint.authorRole,
      source: {
        title: viewpoint.sourceTitle,
        url: viewpoint.sourceUrl,
      },
    };
  });

  const comparisons: Record<string, unknown> = {};
  viewpoints.forEach((left, leftIndex) => {
    viewpoints.slice(leftIndex + 1).forEach((right) => {
      const rightIndex = viewpoints.indexOf(right);
      comparisons[`vp${leftIndex + 1}|vp${rightIndex + 1}`] =
        comparisonDimensions(left, right);
    });
  });

  const findings = model.keyFindings.slice(0, 4).map((finding, index) => ({
    n: String(index + 1).padStart(2, "0"),
    title: model.factors[index]?.categoryLabel ?? "本次探索的关键发现",
    body: finding,
    tag: model.factors[index]?.statusLabel ?? "来源摘要",
    refs: factors[index] ? [`f${index + 1}`] : [],
  }));
  const blindspots = model.newUnderstandings.slice(0, 4).map((item) => ({
    title: "值得重新思考",
    body: item,
    tag: "系统归纳",
  }));
  const unresolved = model.gaps.slice(0, 3).map((gap) => ({
    title: gap.title,
    body: `${gap.relation} ${gap.missingEvidence}`,
    status: "资料不足",
  }));
  const extensions = model.gaps
    .slice(0, 3)
    .map((gap) => ({
      q: gap.nextQuestion,
      why: gap.why,
      hint: gap.missingEvidence,
    }))
    .filter((item) => Boolean(item.q));
  const verification = [
    ...model.factors
      .filter(
        (factor) =>
          factor.evidenceStatus !== "independent-support",
      )
      .slice(0, 3)
      .map((factor) => ({
        title: factor.title,
        body:
          `${factor.statusLabel}。${factor.summary} ` +
          "需要回到来源原文，并补充独立材料后再判断因果或事实。",
      })),
    ...model.gaps.slice(0, 2).map((gap) => ({
      title: gap.title,
      body: gap.missingEvidence,
    })),
  ].slice(0, 4);

  return {
    id: model.question,
    title: model.question,
    subtitle: "一个由真实来源共同照亮的问题",
    lead: `本次检索共整理 ${model.sources.length} 条可回查来源。`,
    startedAt: "本次探索 · 阶段 04",
    stages: [
      { n: 1, name: "观点速览", state: "done" },
      { n: 2, name: "时光机", state: "done" },
      { n: 3, name: "时代回声", state: "done" },
      { n: 4, name: "成因探索", state: "current" },
      { n: 5, name: "观点碰撞", state: "todo" },
      { n: 6, name: "重新认识", state: "todo" },
    ],
    factors: treaFactors,
    relations: treaRelations,
    factorRelations: treaRelations,
    viewpoints: treaViewpoints,
    comparisons,
    revisit: {
      question: model.question,
      questionNote: "",
      findings,
      blindspots,
      unresolved,
      verification,
      extensions,
      initialView: null,
    },
    sourceLabel: model.sourceLabel,
    sourceIds: model.sources.map((source) => source.id),
    viewpointMap: Object.fromEntries(viewpointIdMap),
    sourceLinks: model.sources.map((source) => ({
      id: source.id,
      title: source.title,
      author: source.author,
      dateLabel: source.dateLabel,
      url: source.url,
    })),
    gapRefs: Object.fromEntries(
      model.gaps.map((gap) => [gap.id, gapRefs(model, gap)]),
    ),
  };
}
