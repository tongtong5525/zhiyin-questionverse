export type FollowStatus = "up_to_date" | "updated" | "check_failed";

export type FollowUpdate = {
  title: string;
  text: string;
  snapshotId: string;
  sourceTitle?: string;
  sourceUrl?: string;
};

export type ServerFollow = {
  questionId: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  followedAt: string;
  lastCheckedAt: string | null;
  snapshotId: string | null;
  updatedAt: string | null;
  status: FollowStatus;
  update: FollowUpdate | null;
  checkErrorCode: string | null;
};

export type FollowApiResponse =
  | {
      ok: true;
      follows: ServerFollow[];
      lastCheck?: {
        slug: string;
        status: FollowStatus;
        newSourceCount: number;
        changedSourceCount: number;
        removedSourceCount: number;
        errorCode?: string;
      };
    }
  | {
      ok: false;
      error: {
        code:
          | "INVALID_VISITOR"
          | "QUESTION_NOT_FOUND"
          | "DATABASE_UNAVAILABLE"
          | "DATABASE_ERROR";
        message: string;
      };
    };

export const VISITOR_HEADER = "x-questionverse-visitor";
export const VISITOR_STORAGE_KEY = "questionverse:visitor:v1";
export const FOLLOW_CHANGE_EVENT = "questionverse:follow-change";
