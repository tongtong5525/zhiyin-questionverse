export type RawZhihuSearchItem = {
  Title: string | null;
  Headline: string | null;
  ContentType: string | null;
  ContentID: string | null;
  ContentText: string | null;
  Url: string | null;
  VoteUpCount: number | null;
  CommentCount: number | null;
  AuthorName: string | null;
  AuthorSignature: string | null;
  AuthorAvatar: string | null;
  AuthorBadge: string | null;
  AuthorBadgeText: string | null;
  EditTime: number | null;
  CreateTime: number | null;
  AuthorityLevel: string | null;
  RankingScore: number | null;
  CommentInfoList: Array<{ Content: string | null }> | null;
};

export type SearchIntentValue =
  | "concept"
  | "principle"
  | "method"
  | "application"
  | "comparison"
  | "case";

export type KnowledgeRelationType =
  | "alias"
  | "broader"
  | "narrower"
  | "component"
  | "principle"
  | "method"
  | "metric"
  | "application"
  | "case"
  | "comparison";

export type KnowledgeCategoryValue =
  | "direct"
  | "extension"
  | "application"
  | "case";

export type KnowledgeCategoryAssignment = {
  value: KnowledgeCategoryValue;
  label: string;
  confidence: number;
  evidence: string[];
  reason: string;
};

export type SearchKnowledgeAlias = {
  term: string;
  confidence: number;
  rationale: string;
};

export type SearchKnowledgeRelatedConcept = {
  term: string;
  relation: KnowledgeRelationType;
  relationLabel: string;
  confidence: number;
  rationale: string;
};

export type SearchIntentSignal = {
  value: SearchIntentValue;
  label: string;
  confidence: number;
  evidence: string[];
};

export type KnowledgeExpansionStatus =
  | "completed"
  | "empty_results"
  | "failed"
  | "not_available";

export type SearchKnowledgeExpansion = {
  status: KnowledgeExpansionStatus;
  query: string | null;
  selectedTerms: string[];
  attemptedCalls: number;
  callLimit: 2;
  message: string;
  errorCode?: LiveSearchErrorCode;
};

export type SearchKnowledgeMeta = {
  provider: "keyword";
  explanation: string;
  normalizedQuery: string;
  matchedConcept: {
    id: string;
    canonical: string;
    matchedTerm: string;
    confidence: number;
  } | null;
  aliases: SearchKnowledgeAlias[];
  relatedConcepts: SearchKnowledgeRelatedConcept[];
  intents: SearchIntentSignal[];
  primaryIntent: SearchIntentValue | null;
  lowConfidence: boolean;
  expansion: SearchKnowledgeExpansion;
  sources: {
    originalReturned: number;
    expansionReturned: number;
    expansionAdded: number;
    mergedUnique: number;
    originalCached: boolean;
    expansionCached: boolean | null;
  };
  categories: Record<KnowledgeCategoryValue, number>;
};

export type LiveSourceItem = {
  id: string;
  title: string;
  author: string;
  authorBadge: string;
  authorSignature: string | null;
  contentType: string;
  excerpt: string;
  excerptBasis: "ContentText" | "Headline" | null;
  url: string;
  publishedAt: string;
  timeBasis: "CreateTime" | "EditTime" | null;
  createTime: number | null;
  editTime: number | null;
  authorityLevel: string | null;
  rankingScore: number | null;
  voteUpCount: number | null;
  commentCount: number | null;
  /**
   * Present only for the third-stage knowledge search response. It records
   * which controlled retrieval returned the item without changing `raw`.
   */
  retrievalOrigin?: "original" | "expansion";
  knowledgeCategory?: KnowledgeCategoryAssignment;
  /**
   * Original Zhihu fields. Top-level display fields above are Questionverse
   * derivations and must not be treated as a replacement for this payload.
   */
  raw: RawZhihuSearchItem;
};

export type LiveSearchErrorCode =
  | "INVALID_QUERY"
  | "CLI_UNAVAILABLE"
  | "CLI_BLOCKED"
  | "AUTH_REQUIRED"
  | "AUTH_INVALID"
  | "RATE_LIMIT"
  | "QUOTA_EXCEEDED"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "EMPTY_RESULTS"
  | "UPSTREAM_ERROR";

export type LiveSearchSuccess = {
  ok: true;
  query: string;
  retrievedAt: string;
  items: LiveSourceItem[];
  meta: {
    count: number;
    searchHashId: string;
    cached: boolean;
    provider?: "zhihu" | "global";
    knowledge?: SearchKnowledgeMeta;
  };
};

export type LiveSearchFailure = {
  ok: false;
  query: string;
  error: {
    code: LiveSearchErrorCode;
    message: string;
    actionUrl?: string;
    requestId?: string;
  };
};

export type LiveSearchResponse = LiveSearchSuccess | LiveSearchFailure;
