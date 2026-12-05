export type GardenExploration = {
  id: string;
  questionId: string;
  questionTitle: string;
  completedAt: string;
  growthTriggeredAt: string | null;
  ordinal: number;
};

export type GardenStateResponse =
  | {
      ok: true;
      completions: GardenExploration[];
      growthCount: number;
      pendingGrowthCount: number;
    }
  | {
      ok: false;
      error: GardenApiError;
    };

export type GardenCompletionResponse =
  | {
      ok: true;
      completion: GardenExploration;
      created: boolean;
      growthCount: number;
    }
  | {
      ok: false;
      error: GardenApiError;
    };

export type GardenGrowthResponse =
  | {
      ok: true;
      completion: GardenExploration;
      claimed: boolean;
    }
  | {
      ok: false;
      error: GardenApiError;
    };

export type GardenApiError = {
  code:
    | "INVALID_VISITOR"
    | "INVALID_QUERY"
    | "INVALID_RUN"
    | "INVALID_COMPLETION"
    | "QUESTION_NOT_FOUND"
    | "QUESTION_ID_MISMATCH"
    | "COMPLETION_NOT_FOUND"
    | "DATABASE_UNAVAILABLE"
    | "DATABASE_ERROR";
  message: string;
};
