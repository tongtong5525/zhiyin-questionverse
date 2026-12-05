export const ZHIDA_MODELS = [
  "zhida-fast-1p5",
  "zhida-thinking-1p5",
  "zhida-agent",
] as const;

export type ZhidaModel = (typeof ZHIDA_MODELS)[number];

export const ZHIDA_MODEL_OPTIONS: ReadonlyArray<{
  model: ZhidaModel;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    model: "zhida-fast-1p5",
    label: "快速解读",
    shortLabel: "快速",
    description: "优先缩短等待时间，适合先建立整体认识。",
  },
  {
    model: "zhida-thinking-1p5",
    label: "深度思考",
    shortLabel: "深度",
    description: "更适合梳理原理、条件与概念之间的关系。",
  },
  {
    model: "zhida-agent",
    label: "智能探索",
    shortLabel: "智能探索",
    description: "默认模式，由知乎直答智能检索并组织知识解释。",
  },
];

export const DEFAULT_ZHIDA_MODEL: ZhidaModel = "zhida-agent";

export type ZhidaErrorCode =
  | "INVALID_PARAMETERS"
  | "AUTH_REQUIRED"
  | "AUTH_INVALID"
  | "QUOTA_EXCEEDED"
  | "QUOTA_CHECK_FAILED"
  | "RATE_LIMIT"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "UPSTREAM_ERROR"
  | "UPSTREAM_INVALID_REQUEST"
  | "STREAM_ERROR"
  | "STREAM_INCOMPLETE"
  | "EMPTY_RESPONSE"
  | "GENERATION_IN_PROGRESS"
  | "CANCELLED";

export type ZhidaFailure = {
  ok: false;
  error: {
    code: ZhidaErrorCode;
    message: string;
    requestId?: string;
    quotaRemaining?: number | null;
    retryable: false;
  };
};

export type ZhidaMetaEvent = {
  requestId: string;
  model: ZhidaModel;
  query: string;
  status: "generating" | "cache_hit";
  cached: boolean;
  quotaRemaining?: number | null;
  generatedAt?: string;
};

export type ZhidaTextEvent = {
  text: string;
};

export type ZhidaDoneEvent = {
  requestId: string;
  cached: boolean;
  finishReason: string | null;
  durationMs: number;
  completedAt: string;
};

export type ZhidaErrorEvent = {
  code: ZhidaErrorCode;
  message: string;
  requestId: string;
  quotaRemaining?: number | null;
  retryable: false;
  partial: boolean;
};
