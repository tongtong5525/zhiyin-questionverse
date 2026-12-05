export const journeyStages = [
  {
    id: "overview",
    number: "01",
    label: "观点速览",
    question: "当前问题有哪些被真实来源支撑的讨论焦点？",
    href: "/overview",
  },
  {
    id: "time-machine",
    number: "02",
    label: "时光机",
    question: "这些看法从哪里来？",
    href: "/question/postgrad-or-job/time-machine",
  },
  {
    id: "epoch-echo",
    number: "03",
    label: "时代回声",
    question: "时间改变了什么？",
    href: "/question/postgrad-or-job/epoch-echo",
  },
  {
    id: "factors",
    number: "04",
    label: "成因探索",
    question: "哪些条件在影响判断？",
    href: "/question/postgrad-or-job/factors",
  },
  {
    id: "collision",
    number: "05",
    label: "观点碰撞",
    question: "分歧真正发生在哪里？",
    href: "/question/postgrad-or-job/collision",
  },
  {
    id: "rethink",
    number: "06",
    label: "重新认识",
    question: "现在，你如何理解它？",
    href: "/question/postgrad-or-job/rethink",
  },
] as const;

export type JourneyStageId = (typeof journeyStages)[number]["id"];

export const stageIndexById = Object.fromEntries(
  journeyStages.map((stage, index) => [stage.id, index]),
) as Record<JourneyStageId, number>;

export const getJourneyStage = (id: JourneyStageId) =>
  journeyStages[stageIndexById[id]];
