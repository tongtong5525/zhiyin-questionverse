export type ZhihuDiscoveryErrorCode =
  | "INVALID_QUERY"
  | "INVALID_QUESTION_URL"
  | "INVALID_OFFSET"
  | "INVALID_LIMIT"
  | "AUTH_REQUIRED"
  | "AUTH_INVALID"
  | "RATE_LIMIT"
  | "QUOTA_EXCEEDED"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "EMPTY_RESULTS"
  | "UPSTREAM_ERROR";

export type ZhihuDiscoveryFailure = {
  ok: false;
  error: {
    code: ZhihuDiscoveryErrorCode;
    message: string;
    requestId?: string;
    quotaRemaining?: number | null;
  };
};

export type ZhihuQuestionRecommendation = {
  Title: string;
  Url: string;
};

export type ZhihuQuestionRecommendationSuccess = {
  ok: true;
  query: string;
  retrievedAt: string;
  quotaGroup: "question_discovery";
  items: ZhihuQuestionRecommendation[];
  meta: {
    count: number;
    cached: boolean;
    provider: "zhihu";
  };
};

export type ZhihuAnswerSummaryItem = {
  ContentType: string | null;
  ContentToken: string | null;
  Url: string;
  Summary: string;
};

export type ZhihuQuestionAnswersSuccess = {
  ok: true;
  questionUrl: string;
  retrievedAt: string;
  quotaGroup: "question_discovery";
  items: ZhihuAnswerSummaryItem[];
  paging: {
    IsEnd: boolean | null;
    NextOffset: number | null;
    Totals: number | null;
    IsComplete: boolean;
  };
  meta: {
    count: number;
    cached: boolean;
    provider: "zhihu";
  };
};

export type ZhihuQuestionDiscoveryQuota = {
  APIID: "question_discovery";
  APIName: string;
  TotalQuota: number | null;
  TotalUsed: number | null;
  RemainingQuota: number | null;
};

export type ZhihuQuestionDiscoveryQuotaSuccess = {
  ok: true;
  retrievedAt: string;
  quota: ZhihuQuestionDiscoveryQuota;
  meta: {
    cached: boolean;
  };
};

export type ZhihuQuestionDiscoveryQuotaResponse =
  | ZhihuQuestionDiscoveryQuotaSuccess
  | ZhihuDiscoveryFailure;

export type ZhihuQuestionRecommendationResponse =
  | ZhihuQuestionRecommendationSuccess
  | ZhihuDiscoveryFailure;

export type ZhihuQuestionAnswersResponse =
  | ZhihuQuestionAnswersSuccess
  | ZhihuDiscoveryFailure;
