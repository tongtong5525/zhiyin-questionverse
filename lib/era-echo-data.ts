import type { ChronoNode, ChronoTimeline } from "./time-machine-timeline";

const signalRules = [
  { label: "癌种与分期", pattern: /(癌种|癌症类型|分期|转移|肿瘤)/ },
  { label: "治疗策略", pattern: /(治疗|耐药|复发|手术|化疗|放疗|靶向|免疫)/ },
  { label: "患者处境", pattern: /(患者|副作用|生活质量|经济负担|照护)/ },
  { label: "学历门槛", pattern: /(学历|硕士|研究生|读研|门槛|报考)/ },
  { label: "机会成本", pattern: /(机会成本|学费|生活费|收入|成本|金钱)/ },
  { label: "AI使用边界", pattern: /(AI|人工智能|生成式|大模型|机器学习)/i },
  { label: "论文与图像证据", pattern: /(论文|期刊|SCI|图像|图片|实验数据|原始数据)/i },
  { label: "学术审查", pattern: /(审稿|同行评审|编辑|撤稿|更正|勘误|调查)/ },
  { label: "机构回应", pattern: /(医院|大学|机构|基金|通报|回应|声明)/ },
  { label: "检测与核验", pattern: /(检测|识别|鉴别|质疑|核验|证据)/ },
  { label: "合规与规范", pattern: /(规定|规范|政策|伦理|披露|使用说明)/ },
  { label: "实践经验", pattern: /(工作经验|校招|实践|项目|职场|offer)/i },
  { label: "就业方向", pattern: /(就业|找工作|求职|招聘|岗位|行业)/ },
  { label: "个人动机", pattern: /(逃避|目标|想清楚|迷茫|热爱|方向)/ },
  { label: "家庭压力", pattern: /(家庭|爸妈|父母|家人|亲戚)/ },
  { label: "风险与试错", pattern: /(风险|落榜|失败|止损|后悔|空窗)/ },
  { label: "观看与注意力", pattern: /(观看|刷到|刷短视频|注意力|使用时长|日均|沉迷|上瘾)/ },
  { label: "平台推荐机制", pattern: /(推荐|算法|流量|平台|分发|信息茧房|茧房)/ },
  { label: "审美标准", pattern: /(审美|好看|颜值|标准|偏好)/ },
  { label: "代际与群体差异", pattern: /(老人|年轻人|一代|儿童|学生|群体|代际|女性|男性)/ },
  { label: "媒介环境", pattern: /(媒介|文化|视频|图像|视觉|传播|短视频)/ },
  { label: "消费与商业激励", pattern: /(消费|商业|广告|变现|买单|市场)/ },
] as const;

export type EraComparison = {
  shared: string[];
  appeared: string[];
  absent: string[];
};

function deriveTextSignals(text: string) {
  return signalRules
    .filter((rule) => rule.pattern.test(text))
    .map((rule) => rule.label);
}

export function deriveTopicSignals(text: string) {
  return deriveTextSignals(text);
}

export function deriveSourceSignals(node: ChronoNode) {
  return deriveTextSignals(`${node.title} ${node.excerpt}`);
}

export function compareSourceSignals(
  earlier: ChronoNode,
  later: ChronoNode,
): EraComparison {
  const earlierSignals = new Set(deriveSourceSignals(earlier));
  const laterSignals = new Set(deriveSourceSignals(later));

  return {
    shared: [...earlierSignals].filter((signal) => laterSignals.has(signal)),
    appeared: [...laterSignals].filter((signal) => !earlierSignals.has(signal)),
    absent: [...earlierSignals].filter((signal) => !laterSignals.has(signal)),
  };
}

export function coverageLabel(timeline: ChronoTimeline) {
  if (timeline.source === "live") {
    return `${timeline.rangeStart} → ${timeline.rangeEnd} · ${timeline.nodes.length} 个实时来源`;
  }

  if (timeline.source === "curated") {
    return `${timeline.rangeStart} → ${timeline.rangeEnd} · ${timeline.nodes.length} 个策展来源`;
  }

  return "演示坐标 · 未接入真实来源";
}
