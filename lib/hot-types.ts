export type HotCategoryId =
  | "public"
  | "tech"
  | "entertainment"
  | "life"
  | "education"
  | "sports"
  | "international"
  | "city"
  | "other";

export const HOT_CATEGORIES: {
  id: HotCategoryId;
  label: string;
}[] = [
  { id: "public", label: "公共议题" },
  { id: "tech", label: "科技与商业" },
  { id: "entertainment", label: "娱乐与文化" },
  { id: "life", label: "生活与消费" },
  { id: "education", label: "教育与成长" },
  { id: "sports", label: "体育与游戏" },
  { id: "international", label: "国际" },
  { id: "city", label: "城市相关" },
  { id: "other", label: "其他" },
];

export type HotTopic = {
  id: string;
  rank: number;
  title: string;
  summary: string;
  url: string;
  thumbnailUrl: string;
  category: HotCategoryId;
};

export type HotErrorCode =
  | "CLI_UNAVAILABLE"
  | "CLI_BLOCKED"
  | "AUTH_REQUIRED"
  | "AUTH_INVALID"
  | "RATE_LIMIT"
  | "QUOTA_EXCEEDED"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "UPSTREAM_ERROR";

export type HotTopicsResponse =
  | {
      ok: true;
      retrievedAt: string;
      topics: HotTopic[];
      cached: boolean;
      source: "live" | "cache" | "fallback";
      degraded: boolean;
      warning?: {
        code: HotErrorCode;
        message: string;
      };
    }
  | {
      ok: false;
      error: {
        code: HotErrorCode;
        message: string;
        actionUrl?: string;
      };
    };
